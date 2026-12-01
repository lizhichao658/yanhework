<script setup>
import { computed } from 'vue'
import { buildSegments } from '../core/highlight.js'

const props = defineProps({
  analysis: { type: Object, required: true },
  sourceText: { type: String, default: '' }
})

const segments = computed(() => buildSegments(props.sourceText, props.analysis.violations))
const violations = computed(() => props.analysis.violations)

const RISK_LABEL = { high: '高', medium: '中', low: '低' }

function levelClass(level) {
  return level === 'high' ? 'lv-high' : level === 'medium' ? 'lv-medium' : 'lv-low'
}
</script>

<template>
  <view class="wrap">
    <view class="head">
      <text class="head-title">检查结果</text>
      <text class="head-count">
        共 {{ analysis.summary.total }} 处 · 高 {{ analysis.summary.high }} · 中
        {{ analysis.summary.medium }} · 低 {{ analysis.summary.low }}
      </text>
    </view>

    <view class="block">
      <view class="block-title">原文标注</view>
      <view class="annotated">
        <text
          v-for="(seg, i) in segments"
          :key="i"
          :class="seg.riskLevel ? ['hl', levelClass(seg.riskLevel)] : []"
          >{{ seg.text }}</text
        >
      </view>
    </view>

    <view v-if="violations.length === 0" class="clean">
      <text>未发现问题词条。请注意：这只代表没有命中当前词库，不代表完全不违规。</text>
    </view>

    <view v-else class="block">
      <view class="block-title">问题清单</view>
      <view v-for="v in violations" :key="v.violationId" class="item">
        <view class="item-head">
          <text class="tag" :class="levelClass(v.riskLevel)">{{ RISK_LABEL[v.riskLevel] }}风险</text>
          <text class="cat">{{ v.categoryName }}</text>
          <text class="hit">「{{ v.matchedText }}」</text>
        </view>
        <view class="row"><text class="k">原因</text><text class="v">{{ v.reason }}</text></view>
        <view class="row"><text class="k">依据</text><text class="v">{{ v.lawRef }}</text></view>
        <view class="row"><text class="k">建议</text><text class="v">{{ v.suggestion }}</text></view>
        <view v-if="v.needManualCheck" class="manual">
          <text>可能误命中：请结合上下文判断；此项取决于具体语境与举证材料，必须人工确认</text>
        </view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.wrap {
  margin-top: 32rpx;
}
.head {
  display: flex;
  flex-direction: column;
}
.head-title {
  font-size: 34rpx;
  font-weight: 700;
}
.head-count {
  margin-top: 8rpx;
  font-size: 26rpx;
  color: #666;
}
.block {
  margin-top: 24rpx;
  background: #fff;
  border-radius: 20rpx;
  padding: 32rpx;
}
.block-title {
  font-size: 28rpx;
  font-weight: 600;
  margin-bottom: 16rpx;
}
.annotated {
  font-size: 30rpx;
  line-height: 1.9;
}
.hl {
  border-radius: 6rpx;
  padding: 0 4rpx;
}
.lv-high {
  background: #ffe0e0;
  color: #b31414;
}
.lv-medium {
  background: #fff1d6;
  color: #8a5b00;
}
.lv-low {
  background: #e6f0ff;
  color: #1a4fb3;
}
.clean {
  margin-top: 24rpx;
  padding: 24rpx;
  background: #eef7ee;
  border-radius: 16rpx;
  font-size: 26rpx;
  color: #2f6d2f;
}
.item {
  border-top: 1rpx solid #eee;
  padding-top: 20rpx;
  margin-top: 20rpx;
}
.item:first-child {
  border-top: none;
  margin-top: 0;
  padding-top: 0;
}
.item-head {
  display: flex;
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
}
.tag {
  font-size: 22rpx;
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
  margin-right: 12rpx;
}
.cat {
  font-size: 24rpx;
  color: #666;
  margin-right: 12rpx;
}
.hit {
  font-size: 28rpx;
  font-weight: 600;
}
.row {
  margin-top: 10rpx;
  font-size: 26rpx;
  line-height: 1.6;
}
.k {
  color: #999;
  margin-right: 12rpx;
}
.v {
  color: #333;
}
.manual {
  margin-top: 12rpx;
  font-size: 24rpx;
  color: #8a6d3b;
  background: #fff7e6;
  padding: 12rpx 16rpx;
  border-radius: 10rpx;
}
</style>
