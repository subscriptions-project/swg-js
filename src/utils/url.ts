/**
 * Copyright 2018 The Subscribe with Google Authors. All Rights Reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS-IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import {InterventionType} from '../api/intervention-type';
import {warn} from './log';
import type {Deps} from '../runtime/deps';
import type {Doc} from '../model/doc';
import type {Message} from '../proto/api_messages';

// NOTE: This regex was copied from SwG's AMP extension. https://github.com/ampproject/amphtml/blob/c23bf281f817a2ee5df73f6fd45e9f4b71bb68b6/extensions/amp-subscriptions-google/0.1/amp-subscriptions-google.js#L56
const GOOGLE_DOMAIN_RE = /(^|\.)google\.(com?|[a-z]{2}|com?\.[a-z]{2}|cat)$/;

interface Location {
  href: string;
  protocol: string;
  host: string;
  hostname: string;
  port: string;
  pathname: string;
  search: string;
  hash: string;
  origin: string;
}

/**
 * Cached a-tag to avoid memory allocation during URL parsing.
 */
const a = self.document.createElement('a');

/**
 * We cached all parsed URLs. As of now there are no use cases
 * of AMP docs that would ever parse an actual large number of URLs,
 * but we often parse the same one over and over again.
 */
const cache: {[url: string]: Location} = {};

/**
 * Returns a Location-like object for the given URL. If it is relative,
 * the URL gets resolved.
 * Consider the returned object immutable. This is enforced during
 * testing by freezing the object.
 */
export function parseUrl(url: string): Location {
  const fromCache = cache[url];
  if (fromCache) {
    return fromCache;
  }

  const info = parseUrlWithA(a, url);

  return (cache[url] = info);
}

/**
 * Returns a Location-like object for the given URL. If it is relative,
 * the URL gets resolved.
 */
function parseUrlWithA(a: HTMLAnchorElement, url: string): Location {
  a.href = url;

  const info: Location = {
    href: a.href,
    protocol: a.protocol,
    host: a.host,
    hostname: a.hostname,
    port: a.port == '0' ? '' : a.port,
    pathname: a.pathname,
    search: a.search,
    hash: a.hash,
    origin: a.protocol + '//' + a.host,
  };

  // For data URI a.origin is equal to the string 'null' which is not useful.
  // We instead return the actual origin which is the full URL.
  if (a.origin && a.origin !== 'null') {
    info.origin = a.origin;
  } else if (info.protocol === 'data:' || !info.host) {
    info.origin = info.href;
  }
  return info;
}

/**
 * Parses and builds Object of URL query string.
 * @param query The URL query string.
 */
export function parseQueryString(query: string): {[key: string]: string} {
  if (!query) {
    return {};
  }
  return (/^[?#]/.test(query) ? query.slice(1) : query).split('&').reduce(
    (params, param) => {
      const item = param.split('=');
      try {
        const key = decodeURIComponent(item[0] || '');
        const value = decodeURIComponent(item[1] || '');
        if (key) {
          params[key] = value;
        }
      } catch {
        warn(`SwG could not parse a URL query param: ${item[0]}`);
      }
      return params;
    },
    {} as {[key: string]: string}
  );
}

/**
 * Adds parameters to a query string.
 */
export function addQueryParams(
  url: string,
  params: Record<string, string>
): string {
  return Object.entries(params).reduce(
    (a, [k, v]) => addQueryParam(a, k, v),
    url
  );
}

/**
 * Adds a parameter to a query string.
 */
export function addQueryParam(
  url: string,
  param: string,
  value: string
): string {
  const queryIndex = url.indexOf('?');
  const fragmentIndex = url.indexOf('#');
  let fragment = '';
  if (fragmentIndex != -1) {
    fragment = url.substring(fragmentIndex);
    url = url.substring(0, fragmentIndex);
  }
  if (queryIndex == -1) {
    url += '?';
  } else if (queryIndex < url.length - 1) {
    url += '&';
  }
  url += encodeURIComponent(param) + '=' + encodeURIComponent(value);

  return url + fragment;
}

export function serializeProtoMessageForUrl(message: Message): string {
  return JSON.stringify(message.toArray(false));
}

export function getCanonicalTag(doc: Doc): string | undefined {
  const rootNode = doc.getRootNode();
  const canonicalTag = rootNode.querySelector(
    "link[rel='canonical']"
  ) as HTMLLinkElement;
  return canonicalTag?.href;
}

/**
 * Returns the canonical URL from the canonical tag. If the canonical tag is
 * not present, treat the doc URL itself as canonical.
 */
export function getCanonicalUrl(doc: Doc): string {
  const rootNode = doc.getRootNode();
  return (
    getCanonicalTag(doc) ||
    rootNode.location.origin + rootNode.location.pathname
  );
}

/**
 * Extracts the HTTP(S) origin from an absolute URL string, or returns an empty
 * string if the URL is missing, relative, hostless, or uses a non-HTTP(S)
 * scheme.
 */
export function getHttpOrigin(url: string): string {
  if (!/^https?:\/\//i.test(url)) {
    return '';
  }
  const parsed = parseUrl(url);
  return parsed.host ? parsed.origin : '';
}

const PARSED_URL = parseUrl(self.window.location.href);
const PARSED_REFERRER = parseUrl(self.document.referrer);

/**
 * True for Google domains
 * @param parsedUrl Defaults to the current page's URL
 */
function isGoogleDomain(parsedUrl: Location): boolean {
  return GOOGLE_DOMAIN_RE.test(parsedUrl.hostname);
}

/**
 * True for HTTPS URLs
 * @param parsedUrl Defaults to the current page's URL
 */
export function isSecure(parsedUrl = PARSED_URL): boolean {
  return parsedUrl.protocol === 'https' || parsedUrl.protocol === 'https:';
}

/**
 * True when the page is rendered within a secure Google application or
 * was linked to from a secure Google domain.
 * @param parsedReferrer Defaults to the current page's referrer
 */
export function wasReferredByGoogle(parsedReferrer = PARSED_REFERRER): boolean {
  return isSecure(parsedReferrer) && isGoogleDomain(parsedReferrer);
}

/**
 * Map audience action type to their iframe url prefix.
 * TODO: mhkawano - make all our endpoints into an enum.
 */
const ActionToIframeMapping: Record<InterventionType, string> = {
  [InterventionType.TYPE_SUBSCRIPTION]: '/subscriptionoffersiframe',
  [InterventionType.TYPE_CONTRIBUTION]: '/contributionoffersiframe',
  [InterventionType.TYPE_REGISTRATION_WALL]: '/regwalliframe',
  [InterventionType.TYPE_NEWSLETTER_SIGNUP]: '/newsletteriframe',
  [InterventionType.TYPE_REWARDED_SURVEY]: '/surveyiframe',
  [InterventionType.TYPE_BYO_CTA]: '/byoctaiframe',
  [InterventionType.TYPE_REWARDED_AD]: '/rewardedadiframe',
};

export {ActionToIframeMapping};

export function getQueryParam(param: string, deps: Deps): string | null {
  const queryString = deps.win().location.search;
  const urlParams = new URLSearchParams(queryString);
  return urlParams.get(param);
}
