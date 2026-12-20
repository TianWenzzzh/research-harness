// 极简路由：静态/参数路径、方法匹配、405 Allow 列表；返回路由模板用于日志指标。
export function createRouter() {
  const routes = [];

  function add(method, pattern, handler) {
    const keys = [];
    const regexSource = pattern
      .split('/')
      .map((segment) => {
        if (segment.startsWith(':')) {
          keys.push(segment.slice(1));
          return '([^/]+)';
        }
        return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('/');
    const regex = new RegExp(`^${regexSource}$`);
    routes.push({ method: method.toUpperCase(), pattern, regex, keys, handler });
    return handler;
  }

  function match(method, pathname) {
    const upper = String(method || '').toUpperCase();
    const allowed = [];
    for (const route of routes) {
      const m = route.regex.exec(pathname);
      if (!m) continue;
      if (route.method === upper) {
        const params = {};
        route.keys.forEach((key, index) => {
          try {
            params[key] = decodeURIComponent(m[index + 1]);
          } catch {
            params[key] = m[index + 1];
          }
        });
        return { route, params, allowed: [] };
      }
      if (!allowed.includes(route.method)) allowed.push(route.method);
    }
    if (allowed.length > 0) return { route: null, params: {}, allowed };
    return { route: null, params: {}, allowed: [], notFound: true };
  }

  return { add, match, routes };
}
