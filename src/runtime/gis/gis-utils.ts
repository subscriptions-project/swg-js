import {InterventionType} from '../../api/intervention-type';
import {StorageKeys} from '../../utils/constants';
import {XhrFetcher} from '../fetcher';
import {addQueryParam, parseUrl} from '../../utils/url';
import {serviceUrl} from '../services';
import {setImportantStyles} from '../../utils/style';
import type {Deps} from '../deps';
import type {
  GisCredentialResponse,
  ProcessGisCredentialResult,
} from '../../api/subscriptions';
import type {GisInteropManager} from './gis-interop-manager';
import type {Message} from '../../proto/api_messages';

/**
 * The mode of the GIS.
 */
export enum GisMode {
  GisModeDisabled = 'GIS_MODE_DISABLED',
  GisModeOverlay = 'GIS_MODE_OVERLAY',
}

/**
 * Determines the mode of the GIS.
 */
export function getGisMode(
  action?: InterventionType,
  gisInteropManager?: GisInteropManager,
  gisInterop?: boolean
): GisMode {
  const isGisAllowed = action === InterventionType.TYPE_REGISTRATION_WALL;
  const gisConnecting =
    !!gisInterop || !!gisInteropManager?.isConnectionExpected();
  const useGis = isGisAllowed && gisConnecting;
  if (!useGis) {
    return GisMode.GisModeDisabled;
  }
  return GisMode.GisModeOverlay;
}

export interface MixRrmGisTokensParams {
  idToken: string;
  gisClientId: string;
  gisOrigin?: string;
}

export interface MixRrmGisTokensResponse {
  swgUserToken?: string;
  [key: string]: unknown;
}

/**
 * Calls MixRrmGisTokensAction directly to mix/link RRM and GIS tokens.
 */
export async function mixRrmGisTokens(
  deps: Deps,
  params: MixRrmGisTokensParams
): Promise<MixRrmGisTokensResponse> {
  const fetcher = new XhrFetcher(deps.win());
  const publicationId = deps.pageConfig().getPublicationId();
  const swgUserToken = await deps.storage().get(StorageKeys.USER_TOKEN, true);
  const rrmOrigin = parseUrl(deps.win().location.href).origin;

  const baseUrl = `/publication/${encodeURIComponent(
    publicationId
  )}/mixrrmgistokens`;

  let url = serviceUrl(baseUrl);
  if (swgUserToken) {
    url = addQueryParam(url, 'sut', swgUserToken);
  }
  url = addQueryParam(url, 'id_token', params.idToken);
  url = addQueryParam(url, 'gis_client_id', params.gisClientId);
  url = addQueryParam(url, 'rrm_origin', rrmOrigin);
  if (params.gisOrigin) {
    url = addQueryParam(url, 'gis_origin', params.gisOrigin);
  }

  const emptyMessage: Message = {
    toArray: () => [],
    label: () => 'MixRrmGisTokens',
  };

  return (await fetcher.sendPost(url, emptyMessage)) as MixRrmGisTokensResponse;
}

/**
 * Processes GIS credential internally, handling loading states and iframe completion.
 */
export async function processGisCredentialInternal(
  deps: Deps,
  response: GisCredentialResponse,
  params: {gisClientId: string}
): Promise<ProcessGisCredentialResult> {
  const manager = deps.gisInteropManager();
  const isRegwall = manager?.isRegwallClickPending();

  const dialog = deps.dialogManager().getDialog();
  const loadingView = dialog?.getLoadingView();
  const container = dialog?.getContainer() as HTMLElement;

  if (isRegwall && loadingView && container) {
    loadingView.show();
    setImportantStyles(container, {'display': 'none'});
  }

  let keepLoading = false;
  try {
    const mixResponse = await mixRrmGisTokens(deps, {
      idToken: response.credential!,
      gisClientId: params.gisClientId,
    });

    const swgUserToken = mixResponse?.swgUserToken;

    if (isRegwall) {
      manager!.setRegwallClickPending(false);

      // The regwall completes the login with the mixed token and refreshes
      // entitlements once it closes. Refreshing them before that, while the
      // regwall dialog is still open, lets other flows (e.g. the meter toast)
      // take over the dialog.
      if (swgUserToken) {
        const handled = await manager!.triggerCompleteLogin(swgUserToken);
        if (handled) {
          keepLoading = true;
          return {fromRrm: true};
        }
      }
    }

    // Refresh entitlements for non-regwall flows, or if the regwall couldn't
    // complete the login.
    if (swgUserToken) {
      await deps.entitlementsManager().updateEntitlements(swgUserToken);
    }

    return {fromRrm: false};
  } finally {
    if (!keepLoading && isRegwall && loadingView && container) {
      loadingView.hide();
      setImportantStyles(container, {'display': 'block'});
    }
  }
}
