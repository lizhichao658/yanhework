'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const MAX_BYTES = { image: 8 * 1024 * 1024, audio: 20 * 1024 * 1024, video: 20 * 1024 * 1024 };
const MAX_DURATION = 60;
const PROBE_TIMEOUT = 10000;
const PROBE_OUTPUT_LIMIT = 1024 * 1024;

function mediaError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function detectContainer(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF') {
    const kind = bytes.toString('ascii', 8, 12);
    if (kind === 'WEBP') return 'webp';
    if (kind === 'WAVE') return 'wav';
  }
  if (bytes.length >= 3 && bytes.toString('ascii', 0, 3) === 'ID3') return 'mp3';
  if (bytes.length >= 4 && bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0) {
    // ADTS AAC has layer 00; MPEG audio must have a valid layer/version/rate.
    if ((bytes[1] & 0xf6) === 0xf0) return 'aac';
    if ((bytes[1] & 0x18) !== 0x08 && (bytes[1] & 0x06) !== 0 && (bytes[2] & 0xf0) !== 0 && (bytes[2] & 0xf0) !== 0xf0 && (bytes[2] & 0x0c) !== 0x0c) return 'mp3';
  }
  if (bytes.length >= 12) {
    const firstBox = bytes.toString('ascii', 4, 8);
    if (firstBox === 'ftyp') return bytes.toString('ascii', 8, 12) === 'qt  ' ? 'mov' : 'mp4';
    // Older QuickTime files may omit ftyp. ffprobe must still validate the container.
    if (['moov', 'mdat', 'wide', 'free', 'skip'].includes(firstBox)) return 'mov';
  }
  return null;
}

function defaultProbe(filePath, options) {
  return new Promise((resolve, reject) => {
    execFile(options.probePath || 'ffprobe', options.args, {
      encoding: 'utf8',
      timeout: options.timeout,
      maxBuffer: options.maxBuffer,
      windowsHide: true,
      shell: false
    }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

function parseProbe(result) {
  const output = typeof result === 'string' ? result : result && typeof result.stdout === 'string' ? result.stdout : null;
  if (output !== null) {
    if (Buffer.byteLength(output, 'utf8') > PROBE_OUTPUT_LIMIT) throw mediaError('INVALID_MEDIA', '素材解析结果异常，请重新导出素材后上传。');
    try { return JSON.parse(output); } catch { throw mediaError('INVALID_MEDIA', '素材无法解析，请重新导出素材后上传。'); }
  }
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw mediaError('INVALID_MEDIA', '素材无法解析，请重新导出素材后上传。');
  return result;
}

function realDuration(metadata, streams) {
  const values = [metadata.format && metadata.format.duration, ...streams.map(stream => stream.duration)]
    .filter(value => value !== '' && value !== undefined && value !== null && Number.isFinite(Number(value)) && Number(value) > 0)
    .map(Number);
  return values.length ? Math.max(...values) : null;
}

/**
 * Validates an uploaded, inline media file before any model call.
 * options.probe(filePath, {args, timeout, maxBuffer, probePath}) may be injected in tests.
 * It returns ffprobe JSON (object or string); production always invokes ffprobe directly.
 */
async function validateMedia(asset, options = {}) {
  if (!asset || !Object.hasOwn(MAX_BYTES, asset.type)) throw mediaError('UNSUPPORTED_MEDIA', '仅支持图片、音频和视频素材。');
  const type = asset.type;
  const data = asset.data;
  if (typeof data !== 'string' || !data.length || data.length % 4 !== 0) {
    throw mediaError('INVALID_MEDIA', '素材数据无效，请重新选择本地文件。');
  }
  if (data.length > Math.ceil(MAX_BYTES[type] / 3) * 4) throw mediaError('MEDIA_TOO_LARGE', type === 'image' ? '图片不能超过 8 MB。' : '音视频不能超过 20 MB。');
  // Avoid a repeated-group regex: multi-megabyte uploads can exhaust V8's regex stack.
  // Canonical re-encoding below verifies padding positions and unused trailing bits.
  if (/[^A-Za-z0-9+/=]/.test(data)) throw mediaError('INVALID_MEDIA', '素材数据无效，请重新选择本地文件。');
  const bytes = Buffer.from(data, 'base64');
  if (bytes.toString('base64') !== data || !bytes.length) throw mediaError('INVALID_MEDIA', '素材数据无效，请重新选择本地文件。');
  if (bytes.length > MAX_BYTES[type]) throw mediaError('MEDIA_TOO_LARGE', type === 'image' ? '图片不能超过 8 MB。' : '音视频不能超过 20 MB。');
  const container = detectContainer(bytes);
  const allowed = { image: ['jpeg', 'png', 'webp'], audio: ['mp3', 'wav', 'aac', 'mp4', 'mov'], video: ['mp4', 'mov'] };
  if (!container || !allowed[type].includes(container)) throw mediaError('UNSUPPORTED_MEDIA', '素材实际格式不受支持，或与选择的素材类型不符。请重新导出为常用格式。');
  const extension = container === 'jpeg' ? 'jpg' : type === 'audio' && ['mp4', 'mov'].includes(container) ? 'm4a' : container;
  let tempDirectory;
  try {
    tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'yanhe-media-'));
    await fs.chmod(tempDirectory, 0o700);
    const filePath = path.join(tempDirectory, `${randomUUID()}.${extension}`);
    await fs.writeFile(filePath, bytes, { flag: 'wx', mode: 0o600 });
    const args = ['-v', 'error', '-protocol_whitelist', 'file', '-read_intervals', `%+#${type === 'image' ? 1 : 64}`, '-show_streams', '-show_format', '-show_frames', '-show_entries', 'format=duration,format_name:stream=index,codec_type,codec_name,width,height,duration:stream_disposition=attached_pic:frame=media_type,stream_index', '-of', 'json', filePath];
    let metadata;
    try {
      metadata = parseProbe(await (options.probe || defaultProbe)(filePath, {
        args, timeout: Number.isSafeInteger(options.timeoutMs) && options.timeoutMs > 0 ? Math.min(PROBE_TIMEOUT, options.timeoutMs) : PROBE_TIMEOUT, maxBuffer: PROBE_OUTPUT_LIMIT, probePath: options.probePath
      }));
    } catch (error) {
      if (error && error.code === 'ENOENT') throw mediaError('MEDIA_INSPECTION_UNAVAILABLE', '服务器暂未配置媒体解析工具，此素材需要人工核验。');
      if (error && ['INVALID_MEDIA', 'MEDIA_INSPECTION_UNAVAILABLE'].includes(error.code)) throw error;
      throw mediaError('INVALID_MEDIA', '素材无法解码或解析超时，请重新导出素材；当前需要人工核验。');
    }
    const streams = Array.isArray(metadata.streams) ? metadata.streams : [];
    const frames = Array.isArray(metadata.frames) ? metadata.frames : [];
    const mediaKind = type === 'audio' ? 'audio' : 'video';
    const stream = streams.find(item => item.codec_type === mediaKind && typeof item.codec_name === 'string' && item.codec_name !== 'unknown');
    if (!stream || !frames.some(frame => frame.media_type === mediaKind)) throw mediaError('INVALID_MEDIA', '未能读取到可解码的素材内容，此素材需要人工核验。');
    const format = String(metadata.format && metadata.format.format_name || '').split(',');
    const expectedFormats = {
      jpeg: ['jpeg_pipe', 'image2', 'image2pipe'], png: ['png_pipe', 'image2', 'image2pipe'], webp: ['webp_pipe', 'image2', 'image2pipe'],
      wav: ['wav'], mp3: ['mp3'], aac: ['aac'], mp4: ['mov', 'mp4', 'm4a', '3gp', '3g2', 'mj2'], mov: ['mov', 'mp4', 'm4a', '3gp', '3g2', 'mj2']
    };
    if (!format.some(item => expectedFormats[container].includes(item))) throw mediaError('INVALID_MEDIA', '素材文件头与实际内容不符，请重新导出素材。');
    if (type === 'audio' && streams.some(item => item.codec_type === 'video' && item.disposition?.attached_pic !== 1)) {
      // Album art is safe; a video renamed to .m4a must not bypass video checks.
      throw mediaError('INVALID_MEDIA', '该文件包含视频画面，请通过视频入口上传。');
    }
    const duration = type === 'image' ? null : realDuration(metadata, streams);
    if (type !== 'image' && duration === null) throw mediaError('INVALID_MEDIA', '无法确认素材真实时长，此素材需要人工核验。');
    if (duration !== null && duration > MAX_DURATION) throw mediaError('MEDIA_TOO_LONG', '音视频真实时长不能超过 60 秒，请裁剪后重试。');
    const width = mediaKind === 'video' ? Number(stream.width) : null;
    const height = mediaKind === 'video' ? Number(stream.height) : null;
    if (mediaKind === 'video' && (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0)) throw mediaError('INVALID_MEDIA', '无法识别有效画面尺寸，此素材需要人工核验。');
    const mimeType = type === 'image' ? { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[container]
      : type === 'audio' ? { mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac', mp4: 'audio/mp4', mov: 'audio/mp4' }[container]
        : container === 'mov' ? 'video/quicktime' : 'video/mp4';
    const audioStreams = streams.filter(item => item.codec_type === 'audio');
    // Track presence is independent from successful decoding. Unknown or unreadable
    // audio must remain visible so the caller can create a manual-verification item.
    const hasAudio = audioStreams.length > 0;
    const audioDecodable = hasAudio && audioStreams.every(audioStream =>
      typeof audioStream.codec_name === 'string' && audioStream.codec_name.length > 0 && audioStream.codec_name !== 'unknown' &&
      frames.some(frame => frame.media_type === 'audio' && (Number.isInteger(audioStream.index)
        ? frame.stream_index === audioStream.index
        : audioStreams.length === 1))
    );
    const name = path.basename(String(asset.name || `素材.${extension}`).replace(/\\/g, '/')).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 180) || `素材.${extension}`;
    return {
      type, name, mimeType, data, bytes: bytes.length, duration, width, height, hasAudio, audioDecodable,
      inspectionNote: type === 'video' && !hasAudio ? '已验证视频画面和真实时长，未检测到可识别音轨；音频内容不在本次审核覆盖范围。'
        : hasAudio && !audioDecodable ? '已检测到音轨，但未能验证全部音轨可解码；音频内容需要人工核验。'
          : '已验证素材格式、可解码内容及尺寸或真实时长；AI 识别结论仍需核对。'
    };
  } catch (error) {
    if (error && ['UNSUPPORTED_MEDIA', 'INVALID_MEDIA', 'MEDIA_TOO_LARGE', 'MEDIA_TOO_LONG', 'MEDIA_INSPECTION_UNAVAILABLE'].includes(error.code)) throw error;
    throw mediaError('MEDIA_INSPECTION_UNAVAILABLE', '媒体解析服务暂不可用，此素材需要人工核验。');
  } finally {
    if (tempDirectory) await fs.rm(tempDirectory, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { validateMedia };
