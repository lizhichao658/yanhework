<script setup>
import { ref, computed } from 'vue'
import { onShareAppMessage } from '@dcloudio/uni-app'
import { engine, DICTIONARY_VERSION } from '../../core/engine-instance.js'
import { MAX_INPUT_LENGTH } from '../../core/rule-engine.js'
import ViolationList from '../../components/ViolationList.vue'

const SCENES = [
  { key: 'laozihao', label: '老字号', hint: '品牌与产品宣传' },
  { key: 'feiyi', label: '非遗', hint: '技艺与传承表达' },
  { key: 'other', label: '其它', hint: '地方商家文案' }
]

const SAMPLES = [
  {
    label: '老字号示例',
    text: '宏济堂阿胶，百年老字号，全国销量第一，最正宗的传统工艺，纯正驴皮熬制，吃了立刻见效，欢迎抢购。'
  },
  {
    label: '非遗示例',
    text: '我家的非遗手作，祖传秘方，百年传承，全网最低价，点击领取优惠券，加微信咨询详情。'
  }
]

const text = ref('')
const scene = ref('laozihao')
const analysis = ref(null)
const errorMsg = ref('')

const charCount = computed(() => text.value.length)
const canDetect = computed(() => text.value.trim().length > 0)

function useSample(sample) {
  text.value = sample.text
  errorMsg.value = ''
  analysis.value = null
}

function onDetect() {
  const raw = text.value.trim()
  if (raw.length === 0) {
    errorMsg.value = '请输入需要检查的文案'
    analysis.value = null
    return
  }
  if (raw.length > MAX_INPUT_LENGTH) {
    errorMsg.value = '文案超过 ' + MAX_INPUT_LENGTH + ' 字，请分成几段分别检查'
    analysis.value = null
    return
  }
  errorMsg.value = ''
  analysis.value = engine.analyze(text.value, { scene: scene.value })
}

function reset() {
  text.value = ''
  analysis.value = null
  errorMsg.value = ''
}

onShareAppMessage(() => ({
  title: '言合 · 老字号与非遗营销文案检查助手',
  path: '/pages/index/index'
}))
</script>

<template>
  <view class="page">
    <view class="brand-card">
      <view class="brand-row">
        <view class="brand-mark">言</view>
        <view class="brand-copy">
          <view class="brand-name">言合</view>
          <view class="brand-desc">老字号与非遗营销文案检查助手</view>
        </view>
        <view class="local-badge">本地检查</view>
      </view>
      <view class="brand-footer">
        <text>词库 {{ DICTIONARY_VERSION }}</text>
        <text class="dot">·</text>
        <text>输入内容不上传</text>
      </view>
    </view>

    <view class="section-card">
      <view class="section-head">
        <view>
          <view class="section-title">选择适用场景</view>
          <view class="section-sub">场景会影响后续检查规则</view>
        </view>
      </view>

      <view class="scene-grid">
        <view
          v-for="item in SCENES"
          :key="item.key"
          class="scene-item"
          :class="{ active: scene === item.key }"
          @click="scene = item.key"
        >
          <view class="scene-name">{{ item.label }}</view>
          <view class="scene-hint">{{ item.hint }}</view>
        </view>
      </view>
    </view>

    <view class="section-card input-card">
      <view class="section-head">
        <view class="section-title">输入营销文案</view>
        <view class="limit">最多 {{ MAX_INPUT_LENGTH }} 字</view>
      </view>

      <textarea
        v-model="text"
        class="copy-input"
        :maxlength="-1"
        placeholder="粘贴需要检查的文案，例如：百年老字号，全国销量第一……"
        placeholder-class="input-placeholder"
      />

      <view class="input-meta">
        <view class="sample-row">
          <text class="sample-label">快速体验</text>
          <text
            v-for="sample in SAMPLES"
            :key="sample.label"
            class="sample-link"
            @click="useSample(sample)"
          >{{ sample.label }}</text>
        </view>
        <text class="counter">{{ charCount }} / {{ MAX_INPUT_LENGTH }}</text>
      </view>

      <view v-if="errorMsg" class="error-box">{{ errorMsg }}</view>

      <view class="action-row">
        <button class="reset-btn" @click="reset">清空</button>
        <button class="detect-btn" :disabled="!canDetect" @click="onDetect">开始检查</button>
      </view>
    </view>

    <view v-if="!analysis" class="guide-card">
      <view class="guide-title">当前可识别</view>
      <view class="guide-list">
        <view class="guide-item"><text class="guide-dot high"></text>绝对化用语与效果承诺</view>
        <view class="guide-item"><text class="guide-dot medium"></text>无依据的数据与传承表述</view>
        <view class="guide-item"><text class="guide-dot low"></text>平台限制与竞品误用</view>
      </view>
      <view class="guide-note">检查结果仅作初筛，不替代法务审核。</view>
    </view>

    <ViolationList v-if="analysis" :analysis="analysis" :source-text="text" />

    <view v-if="analysis && !analysis.isMarketingContent" class="notice-card">
      这段文字看起来不像营销文案。仍可继续检查，但部分结果可能不适用。
    </view>

    <view class="safe-bottom"></view>
  </view>
</template>

<style scoped>
.page {
  min-height: 100vh;
  padding: 24rpx 28rpx 40rpx;
  background: #f5f6f7;
}

.brand-card,
.section-card,
.guide-card,
.notice-card {
  background: #ffffff;
  border-radius: 20rpx;
}

.brand-card {
  padding: 28rpx;
}

.brand-row {
  display: flex;
  align-items: center;
}

.brand-mark {
  width: 76rpx;
  height: 76rpx;
  border-radius: 20rpx;
  background: #07c160;
  color: #ffffff;
  font-size: 38rpx;
  font-weight: 700;
  line-height: 76rpx;
  text-align: center;
  flex-shrink: 0;
}

.brand-copy {
  flex: 1;
  min-width: 0;
  margin-left: 20rpx;
}

.brand-name {
  font-size: 32rpx;
  font-weight: 700;
  line-height: 1.25;
}

.brand-desc {
  margin-top: 6rpx;
  font-size: 24rpx;
  color: #7a7e83;
  line-height: 1.45;
}

.local-badge {
  flex-shrink: 0;
  padding: 8rpx 14rpx;
  border-radius: 999rpx;
  background: #eaf9f0;
  color: #079447;
  font-size: 22rpx;
}

.brand-footer {
  display: flex;
  align-items: center;
  margin-top: 22rpx;
  padding-top: 18rpx;
  border-top: 1rpx solid #f0f1f2;
  color: #9a9ea5;
  font-size: 22rpx;
}

.dot {
  margin: 0 10rpx;
}

.section-card {
  margin-top: 20rpx;
  padding: 28rpx;
}

.section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.section-title {
  font-size: 30rpx;
  font-weight: 600;
  line-height: 1.35;
}

.section-sub,
.limit {
  margin-top: 6rpx;
  color: #9a9ea5;
  font-size: 22rpx;
}

.scene-grid {
  display: flex;
  margin-top: 22rpx;
}

.scene-item {
  flex: 1;
  min-width: 0;
  padding: 20rpx 12rpx;
  border: 2rpx solid #eceef0;
  border-radius: 14rpx;
  background: #fafafa;
  text-align: center;
}

.scene-item + .scene-item {
  margin-left: 14rpx;
}

.scene-item.active {
  border-color: #07c160;
  background: #eefbf3;
}

.scene-name {
  font-size: 27rpx;
  font-weight: 600;
}

.scene-item.active .scene-name {
  color: #078d45;
}

.scene-hint {
  margin-top: 6rpx;
  overflow: hidden;
  color: #9a9ea5;
  font-size: 20rpx;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.copy-input {
  width: 100%;
  height: 300rpx;
  margin-top: 22rpx;
  padding: 22rpx;
  border-radius: 14rpx;
  background: #f7f8f8;
  color: #1f2329;
  font-size: 28rpx;
  line-height: 1.65;
}

.input-placeholder {
  color: #b4b7bc;
}

.input-meta {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-top: 16rpx;
}

.sample-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  flex: 1;
}

.sample-label {
  margin-right: 10rpx;
  color: #9a9ea5;
  font-size: 22rpx;
}

.sample-link {
  margin: 0 18rpx 8rpx 0;
  color: #078d45;
  font-size: 22rpx;
}

.counter {
  flex-shrink: 0;
  margin-left: 16rpx;
  color: #b0b3b8;
  font-size: 22rpx;
}

.error-box {
  margin-top: 16rpx;
  padding: 16rpx 18rpx;
  border-radius: 12rpx;
  background: #fff1f0;
  color: #d93025;
  font-size: 24rpx;
}

.action-row {
  display: flex;
  margin-top: 22rpx;
}

.reset-btn,
.detect-btn {
  height: 84rpx;
  border-radius: 14rpx;
  font-size: 28rpx;
  font-weight: 600;
  line-height: 84rpx;
}

.reset-btn {
  width: 180rpx;
  margin-right: 16rpx;
  background: #f2f3f5;
  color: #4e535a;
}

.detect-btn {
  flex: 1;
  background: #07c160;
  color: #ffffff;
}

.detect-btn[disabled] {
  background: #9eddb8;
  color: #ffffff;
}

.guide-card {
  margin-top: 20rpx;
  padding: 28rpx;
}

.guide-title {
  font-size: 28rpx;
  font-weight: 600;
}

.guide-list {
  margin-top: 18rpx;
}

.guide-item {
  display: flex;
  align-items: center;
  color: #4e535a;
  font-size: 25rpx;
  line-height: 2;
}

.guide-dot {
  width: 12rpx;
  height: 12rpx;
  margin-right: 14rpx;
  border-radius: 50%;
}

.guide-dot.high {
  background: #e64340;
}

.guide-dot.medium {
  background: #f0a020;
}

.guide-dot.low {
  background: #2f6bff;
}

.guide-note {
  margin-top: 16rpx;
  padding-top: 16rpx;
  border-top: 1rpx solid #f0f1f2;
  color: #9a9ea5;
  font-size: 22rpx;
}

.notice-card {
  margin-top: 20rpx;
  padding: 24rpx;
  background: #fff8e8;
  color: #8a6414;
  font-size: 24rpx;
  line-height: 1.6;
}

.safe-bottom {
  height: calc(24rpx + env(safe-area-inset-bottom));
}
</style>
