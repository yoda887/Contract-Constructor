import { useEffect, useState } from 'react';
import type { AppPart } from '../../components/common/HomeLayout';

const QUESTIONNAIRE = '#/anketa';

interface AppRoute {
  part: AppPart;
  /** Template from a direct link to its questionnaire. */
  templateId?: string;
}

export function parseRoute(hash: string): AppRoute {
  const match = /^#\/anketa(?:\/([^/?]+))?/.exec(hash);
  if (!match) return { part: 'constructor' };
  let templateId = match[1];
  try {
    templateId = templateId && decodeURIComponent(templateId);
  } catch {
    // a broken link: the id will simply not be found
  }
  return { part: 'questionnaire', templateId };
}

/** Link that opens a new questionnaire of this template at once. */
export function questionnaireLink(templateId: string): string {
  return `${window.location.href.split('#')[0]}${QUESTIONNAIRE}/${encodeURIComponent(templateId)}`;
}

/** Each part has an address of its own; the browser's Back button works between them. */
export function useAppRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));

  useEffect(() => {
    const onHashChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const goTo = (part: AppPart) => {
    window.location.hash = part === 'questionnaire' ? QUESTIONNAIRE : '#/';
  };
  /** The link was used: reloading the page must not start one more contract. */
  const dropTemplate = () => {
    window.history.replaceState(window.history.state, '', QUESTIONNAIRE);
    setRoute({ part: 'questionnaire' });
  };

  return { ...route, goTo, dropTemplate };
}
