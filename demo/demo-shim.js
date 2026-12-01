// 离线演示：拦截页面发出的 fetch，用内置夹具替代真实审核服务。
// 不联网、不调用模型；仅用于评审现场打不开公网时展示交互与结果形态。
(function () {
  var fixtures = window.__YANHE_DEMO_FIXTURES__ || []

  function reply(data) {
    return Promise.resolve({
      ok: true,
      status: 200,
      json: function () { return Promise.resolve(data) }
    })
  }

  function pick(body) {
    var text = (body && body.text) || ''
    for (var i = 0; i < fixtures.length; i += 1) {
      if (text && fixtures[i].text.indexOf(text.slice(0, 8)) === 0) return fixtures[i]
    }
    var scene = body && body.scene
    for (var j = 0; j < fixtures.length; j += 1) {
      if (fixtures[j].scene === scene) return fixtures[j]
    }
    return fixtures[0]
  }

  window.fetch = function (url, options) {
    var target = String(url)
    if (target.indexOf('/api/demo/health') !== -1) {
      return reply({
        ok: true,
        enabled: true,
        configured: true,
        remainingCny: 2.98,
        dailyBudgetCny: 3,
        perIp: 3,
        model: null,
        promptVersion: 'rule-demo'
      })
    }
    if (target.indexOf('/api/demo/review') !== -1) {
      var body = {}
      try { body = JSON.parse((options && options.body) || '{}') } catch (e) { body = {} }
      var item = pick(body)
      return reply({ ok: true, demo: { remainingCny: 2.98 }, result: item.result })
    }
    return Promise.reject(new Error('OFFLINE_DEMO_ONLY'))
  }
})()
