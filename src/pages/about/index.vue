<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'
import { DICTIONARY_VERSION } from '../../core/engine-instance.js'

onShareAppMessage(() => ({
  title: '言合 · 工具说明',
  path: '/pages/about/index'
}))
</script>

<template>
  <view class="page">
    <view class="profile-card">
      <view class="profile-mark">言</view>
      <view class="profile-name">言合</view>
      <view class="profile-desc">让地方商家的营销表达更准确、更可核查</view>
      <view class="version">当前版本 0.1.0 · 词库 {{ DICTIONARY_VERSION }}</view>
    </view>

    <view class="content-card">
      <view class="section-title">适用对象</view>
      <view class="paragraph">面向山东老字号、非遗传承人、地方农产品商家及内容运营人员，用于营销文案发布前的本地合规初筛。</view>
    </view>

    <view class="content-card">
      <view class="section-title">当前能力</view>
      <view class="feature-row"><text class="feature-index">01</text><text class="feature-text">识别绝对化用语、功效承诺、无依据数据和传承表述等风险</text></view>
      <view class="feature-row"><text class="feature-index">02</text><text class="feature-text">展示命中位置、判断原因、依据与修改建议</text></view>
      <view class="feature-row"><text class="feature-index">03</text><text class="feature-text">对可能误命中的词条提示人工结合上下文复核</text></view>
    </view>

    <view class="content-card">
      <view class="section-title">AI 使用说明</view>
      <view class="paragraph">当前版本使用本地确定性规则完成初筛，尚未接入大模型改写。后续接入 AI 时，将在作品说明文档中如实披露模型、提示词版本、使用环节以及人机分工。</view>
    </view>

    <view class="content-card">
      <view class="section-title">数据与隐私</view>
      <view class="paragraph">当前文案只在设备本地参与规则匹配，不上传服务器。清理小程序缓存或退出页面后，输入内容不会由本工具主动保存。</view>
    </view>

    <view class="disclaimer-card">
      <view class="disclaimer-title">重要提示</view>
      <view class="disclaimer-text">本工具输出仅供营销文案初筛参考，不构成法律意见，也不能替代市场监管部门、平台规则或专业法务人员的最终判断。</view>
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

.profile-card,
.content-card,
.disclaimer-card {
  background: #ffffff;
  border-radius: 20rpx;
}

.profile-card {
  padding: 40rpx 28rpx 32rpx;
  text-align: center;
}

.profile-mark {
  width: 112rpx;
  height: 112rpx;
  margin: 0 auto;
  border-radius: 30rpx;
  background: #07c160;
  color: #ffffff;
  font-size: 52rpx;
  font-weight: 700;
  line-height: 112rpx;
}

.profile-name {
  margin-top: 20rpx;
  font-size: 36rpx;
  font-weight: 700;
}

.profile-desc {
  margin-top: 8rpx;
  color: #6f747b;
  font-size: 25rpx;
}

.version {
  margin-top: 16rpx;
  color: #a0a4aa;
  font-size: 21rpx;
}

.content-card {
  margin-top: 20rpx;
  padding: 28rpx;
}

.section-title {
  font-size: 28rpx;
  font-weight: 600;
}

.paragraph {
  margin-top: 14rpx;
  color: #5f646b;
  font-size: 25rpx;
  line-height: 1.8;
}

.feature-row {
  display: flex;
  margin-top: 18rpx;
  color: #5f646b;
  font-size: 25rpx;
  line-height: 1.65;
}

.feature-index {
  width: 54rpx;
  flex-shrink: 0;
  color: #07a653;
  font-size: 21rpx;
  font-weight: 700;
}

.feature-text {
  flex: 1;
}

.disclaimer-card {
  margin-top: 20rpx;
  padding: 26rpx 28rpx;
  background: #fff8e8;
}

.disclaimer-title {
  color: #7d5b13;
  font-size: 26rpx;
  font-weight: 600;
}

.disclaimer-text {
  margin-top: 10rpx;
  color: #8a6414;
  font-size: 23rpx;
  line-height: 1.7;
}

.safe-bottom {
  height: calc(24rpx + env(safe-area-inset-bottom));
}
</style>
