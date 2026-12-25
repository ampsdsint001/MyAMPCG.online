(function() {
  let scriptUrl = '';
  if (document.currentScript && document.currentScript.src) {
    scriptUrl = document.currentScript.src;
  } else {
    const scripts = document.getElementsByTagName('script');
    for (let i = 0; i < scripts.length; i++) {
      if (scripts[i].src && scripts[i].src.includes('widget.js')) {
        scriptUrl = scripts[i].src;
        break;
      }
    }
  }

  const hostUrl = scriptUrl ? new URL(scriptUrl).origin : 'https://support.weverify.works';
  
  let widgetUrl = hostUrl + '/widget-embed';
  const params = new URLSearchParams();
  if (window.WeVerifyHelpdesk) {
    if (window.WeVerifyHelpdesk.logoUrl) {
      params.append('logoUrl', window.WeVerifyHelpdesk.logoUrl);
    }
    if (window.WeVerifyHelpdesk.agentAvatarUrl) {
      params.append('agentAvatarUrl', window.WeVerifyHelpdesk.agentAvatarUrl);
    }
  }
  const queryString = params.toString();
  if (queryString) {
    widgetUrl += '?' + queryString;
  }

  const iframe = document.createElement('iframe');
  iframe.src = widgetUrl;
  iframe.style.position = 'fixed';
  iframe.style.bottom = '0';
  iframe.style.right = '0';
  iframe.style.width = '100px';
  iframe.style.height = '100px';
  iframe.style.border = 'none';
  iframe.style.zIndex = '2147483647';
  iframe.style.backgroundColor = 'transparent';
  iframe.style.colorScheme = 'light';
  iframe.allowTransparency = 'true';
  iframe.id = 'weverify-helpdesk-iframe';
  
  // Basic responsive resizing
  const updateSize = (isOpen) => {
    if (isOpen) {
      if (window.innerWidth <= 640) {
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        iframe.style.bottom = '0';
        iframe.style.right = '0';
      } else {
        iframe.style.width = '420px';
        iframe.style.height = '720px';
        iframe.style.bottom = '10px';
        iframe.style.right = '10px';
      }
    } else {
      iframe.style.width = '100px';
      iframe.style.height = '100px';
      iframe.style.bottom = '0';
      iframe.style.right = '0';
    }
  };

  let widgetOpen = false;

  window.addEventListener('resize', () => {
    updateSize(widgetOpen);
  });

  window.addEventListener('message', (e) => {
    if (e.origin !== hostUrl) return;
    
    if (e.data === 'weverify-widget-open') {
      widgetOpen = true;
      updateSize(true);
    } else if (e.data === 'weverify-widget-close') {
      widgetOpen = false;
      updateSize(false);
    }
  });

  if (document.readyState === 'complete') {
    document.body.appendChild(iframe);
  } else {
    window.addEventListener('load', () => {
      document.body.appendChild(iframe);
    });
  }
})();
