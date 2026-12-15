/* eslint-disable */
var s = []
var hexDigits = "0123456789abcdef"
for (var i = 0; i < 36; i++) {
  s[i] = hexDigits.substr(Math.floor(Math.random() * 0x10), 1)
}
s[14] = "4" // bits 12-15 of the time_hi_and_version field to 0010
s[19] = hexDigits.substr((s[19] & 0x3) | 0x8, 1) // bits 6-7 of the clock_seq_hi_and_reserved to 01
s[8] = s[13] = s[18] = s[23] = "-"

var uuid = s.join("")

sessionStorage.setItem("uuid_sensors", uuid)

let href = window.location.href
let pathArr = href
  .split("?")[0]
  .split("//")[1]
  .split("/")
let path = pathArr.splice(pathArr.length - 1, 1).join("")

if (path === "login-new" || path === "login_cn" || path === "register-new") {
  const paraObj = ((url) => {
    if (!url || url.indexOf("?") == -1) {
      return
    }
    let paraName = url.split("?")[1]
    return setObject(paraName) //封装成对象
  })(window.location.href)

  function setObject(paraName) {
    let obj = {}
    let arr1 = paraName.split("&")
    arr1.forEach((item) => {
      let str = item.split("=")
      let key = str[0]
      let val = str[1]
      obj[key] = val
    })
    return obj
  }

  ;(function scView() {
    let scParams = {
      // page_type: "log_test",
      source: paraObj?.source || "",
      from_site: paraObj?.site || "",
      device_id: paraObj?.device_id || "",
      ai_platform: paraObj?.ai_platform || "",
      client_source: paraObj?.client_source || "",
      integration_type: paraObj?.integration_type || "",
      mcp_type: paraObj?.mcp_type || "",
      plugin_ver: paraObj?.plugin_ver || "",
      new_time: new Date().getTime()
    }
    const name =
      path === "login-new" || path === "register-new"
        ? "start_loading_html"
        : "start_loading_html_cn"
    scEvent(name, scParams)
  })()
  // 埋点事件
  function scEvent(name, params) {
    const sensors = window.sensors
    if (params.source) {
      params.source = Number(params.source)
    }
    // sensors.login(uuid)
    // 设置公共属性;
    sensors.registerPage({
      tid: "UA-CscOperation-Web",
      pid: "",
      pver: "",
      psource: "",
      track_id: "",
      uid: "",
      event_time: Math.floor(Date.now() / 1000)
    })
    sensors.track(name, params)
  }
}
