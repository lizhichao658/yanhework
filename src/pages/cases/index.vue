<script setup>
import { onShareAppMessage } from '@dcloudio/uni-app'

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

onShareAppMessage(() => ({
  title: '言合 · 运行案例',
  path: '/pages/cases/index'
}))
</script>

<template>
  <view class="page">
    <view class="intro-card">
      <view class="intro-kicker">RUNNING EVIDENCE</view>
      <view class="intro-title">运行案例</view>
      <view class="intro-desc">用于沉淀真实输入、AI 输出、人工修改和复检结果，形成可复核的工具价值证据。</view>
    </view>

    <view class="empty-card">
      <view class="empty-icon">案</view>
      <view class="empty-title">案例框架已就绪</view>
      <view class="empty-desc">当前尚未录入真实运行案例，不展示模拟数据。</view>
      <button class="home-btn" @click="goHome">去检测一条文案</button>
    </view>

    <view class="standard-card">
      <view class="card-title">每条案例应包含</view>
      <view class="standard-item">
        <text class="step">01</text>
        <view class="step-copy"><view class="step-title">输入与场景</view><view class="step-desc">原始文案、使用平台、目标用户</view></view>
      </view>
      <view class="standard-item">
        <text class="step">02</text>
        <view class="step-copy"><view class="step-title">AI 协作过程</view><view class="step-desc">模型、提示词版本、输出结果</view></view>
      </view>
      <view class="standard-item">
        <text class="step">03</text>
        <view class="step-copy"><view class="step-title">人工修改</view><view class="step-desc">修改前后差异、判断依据</view></view>
      </view>
      <view class="standard-item">
        <text class="step">04</text>
        <view class="step-copy"><view class="step-title">复检与价值</view><view class="step-desc">复检结果、耗时或质量改善</view></view>
      </view>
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

.intro-card,
.empty-card,
.standard-card {
  background: #ffffff;
  border-radius: 20rpx;
}

.intro-card {
  padding: 30rpx;
}

.intro-kicker {
  color: #07a653;
  font-size: 20rpx;
  font-weight: 700;
  letter-spacing: 2rpx;
}

.intro-title {
  margin-top: 10rpx;
  font-size: 38rpx;
  font-weight: 700;
}

.intro-desc {
  margin-top: 12rpx;
  color: #7a7e83;
  font-size: 25rpx;
  line-height: 1.7;
}

.empty-card {
  margin-top: 20rpx;
  padding: 52rpx 32rpx;
  text-align: center;
}

.empty-icon {
  width: 104rpx;
  height: 104rpx;
  margin: 0 auto;
  border-radius: 28rpx;
  background: #eefbf3;
  color: #07a653;
  font-size: 42rpx;
  font-weight: 700;
  line-height: 104rpx;
}

.empty-title {
  margin-top: 24rpx;
  font-size: 30rpx;
  font-weight: 600;
}

.empty-desc {
  margin-top: 10rpx;
  color: #9a9ea5;
  font-size: 24rpx;
  line-height: 1.6;
}

.home-btn {
  width: 300rpx;
  height: 76rpx;
  margin: 30rpx auto 0;
  border-radius: 14rpx;
  background: #07c160;
  color: #ffffff;
  font-size: 26rpx;
  line-height: 76rpx;
}

.standard-card {
  margin-top: 20rpx;
  padding: 28rpx;
}

.card-title {
  margin-bottom: 12rpx;
  font-size: 28rpx;
  font-weight: 600;
}

.standard-item {
  display: flex;
  padding: 22rpx 0;
  border-bottom: 1rpx solid #f0f1f2;
}

.standard-item:last-child {
  border-bottom: 0;
}

.step {
  width: 56rpx;
  color: #07a653;
  font-size: 22rpx;
  font-weight: 700;
}

.step-copy {
  flex: 1;
}

.step-title {
  font-size: 26rpx;
  font-weight: 600;
}

.step-desc {
  margin-top: 5rpx;
  color: #8d9198;
  font-size: 23rpx;
}

.safe-bottom {
  height: calc(24rpx + env(safe-area-inset-bottom));
}
</style>
