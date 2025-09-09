// assets/js/analytics.js

// UTM store (session)
(function(){
  const u = new URL(location.href);
  const utm = ["utm_source","utm_medium","utm_campaign","utm_content"].reduce((m,k)=>{
    if (u.searchParams.get(k)) m[k]=u.searchParams.get(k);
    return m;
  }, {});
  if (Object.keys(utm).length) sessionStorage.setItem("utm", JSON.stringify(utm));
})();

// GA4 stuff
export function track(event, props = {}) {
  // If GA dataLayer exists, push a custom event; otherwise do nothing.
  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push({ event, ...props });
  }
}

