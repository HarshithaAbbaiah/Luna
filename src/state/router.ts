import { useEffect, useState } from 'react';

/** Minimal hash router – works offline and from any sub-path without server config. */
export type Route =
  | { name: 'home' }
  | { name: 'calendar' }
  | { name: 'log'; date?: string }
  | { name: 'insights' }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'calendar':
      return { name: 'calendar' };
    case 'log':
      return { name: 'log', date: parts[1] };
    case 'insights':
      return { name: 'insights' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'home' };
  }
}

export function href(route: Route): string {
  if (route.name === 'home') return '#/';
  if (route.name === 'log' && route.date) return `#/log/${route.date}`;
  return `#/${route.name}`;
}

export function navigate(route: Route): void {
  window.location.hash = href(route);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
