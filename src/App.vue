<script setup>
import { onLaunch } from '@dcloudio/uni-app'

onLaunch(() => {
  console.log('[言合] 微信小程序启动')
})
</script>

<style>
page {
  min-height: 100%;
  background: #f5f6f7;
  color: #1f2329;
  font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif;
}

view,
text,
button,
textarea {
  box-sizing: border-box;
}

button::after {
  border: 0;
}
</style>
