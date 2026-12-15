// 移动端的对应访问路径
const mobilePathMap = {
  "/": "/m/",
  "/web/": "/m/",
  "/web/overview": "/m/",
  "/web/products": "/m/products",
  "/web/subscription": "/m/subscription",
  "/web/sub-update": "/m/subscription?update=1",
  "/web/cancel-showinfo-new": "/m/subscription",
  "/web/redeem": "/m/redeem",
  "/web/profile": "/m/profile",
  "/web/change-password": "/m/profile?password=1",
  "/web/history": "/m/orders",
  "/web/coupon": "/m/coupons",
  "/web/login": "/m/login",
  "/web/login-new": "/m/login",
  "/web/login_cn": "/m/login",
  "/web/reset-new": "/m/login?reset=1",
  "/web/reset_cn": "/m/login?reset=1",
  "/web/reset": "/m/login?reset=1",
  "/web/register-new": "/m/register",
  "/profile/changeMobile": "/m/profile?changeMobile=1"
}

const currentPath = window.location.pathname

let redirectPath = mobilePathMap[currentPath]
if (redirectPath) {
  let search = window.location.search
  if (search && redirectPath.indexOf("?") > 0) {
    search = search.replace("?", "&")
  }
  redirectPath += search

  switch (currentPath) {
    case "/web/login_cn":
      redirectPath = redirectPath
        .replace("?username=", "?account=")
        .replace("&username=", "&account=")
      break
    case "/web/login-new":
      redirectPath = redirectPath
        .replace("?email=", "?account=")
        .replace("&email=", "&account=")
      break
  }

  ;(function(a, b) {
    if (
      /(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows ce|xda|xiino/i.test(
        a
      )
    )
      window.location.replace(b)
  })(navigator.userAgent || navigator.vendor || window.opera, redirectPath)
}
