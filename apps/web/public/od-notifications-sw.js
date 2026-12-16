// Browser service workers must be served as JavaScript files. This tiny
// runtime exists only to display task-completion notifications and focus
// the existing OpenDesign tab when the user clicks one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const scope = new URL(self.registration.scope);
  const belongsToStudio = (value) => {
    try {
      const url = new URL(value, scope);
      return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
    } catch {
      return false;
    }
  };
  const targetUrl = typeof data.url === 'string' && belongsToStudio(data.url) ? data.url : scope.href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    const sameOrigin = windows.find((client) => belongsToStudio(client.url));

    if (sameOrigin) {
      if ('navigate' in sameOrigin) {
        try {
          await sameOrigin.navigate(targetUrl);
        } catch {
          /* focus the existing tab below */
        }
      }
      return sameOrigin.focus();
    }

    if (self.clients.openWindow) {
      return self.clients.openWindow(targetUrl);
    }
    return undefined;
  })());
});
