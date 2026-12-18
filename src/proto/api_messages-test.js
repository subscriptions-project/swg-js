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

/**
 * @fileoverview Protos for SwG client/iframe messaging
 * Auto generated, do not edit
 */

import {AccountCreationRequest, ActionRequest, ActionType, AddPreferredSourceRequest, AddPreferredSourceResponse, AddPreferredSourceStatus, AlreadySubscribedResponse, AnalyticsContext, AnalyticsEvent, AnalyticsEventMeta, AnalyticsRequest, AudienceActivityClientLogsRequest, CloseWindowRequest, CompleteAudienceActionResponse, CtaMode, Duration, ElementCoordinates, EmailValidationStatus, EntitlementJwt, EntitlementResult, EntitlementSource, EntitlementsRequest, EntitlementsResponse, EventOriginator, EventParams, FinishedLoggingResponse, GisMode, GisSignIn, LinkSaveTokenRequest, LinkingInfoResponse, LoginButtonCoordinates, OpenDialogRequest, OptInType, PreferredSourcesAddSourceTrigger, PreferredSourcesInstallType, ReaderSurfaceType, RewardedAdAlternateActionRequest, RewardedAdLoadAdRequest, RewardedAdLoadAdResponse, RewardedAdViewAdRequest, SkuSelectedResponse, SmartBoxMessage, StartGisSignIn, SubscribeResponse, SubscriptionLinkingCompleteResponse, SubscriptionLinkingLinkResult, SubscriptionLinkingResponse, SurveyAnswer, SurveyDataTransferRequest, SurveyDataTransferResponse, SurveyQuestion, Timestamp, ToastCloseRequest, UpdateAddPreferredSourceButtonRequest, ViewSubscriptionsResponse, deserialize, getLabel} from './api_messages';

describe('deserialize', () => {
  it('throws if deserialization fails', () => {
    expect(() => deserialize(['fakeDataType'])).toThrow('Deserialization failed for fakeDataType');
    expect(() => deserialize()).toThrow('Deserialization failed for undefined');
  });
});

describe('getLabel', () => {
  it('gets label from a proto constructor', () => {
    expect(getLabel(AccountCreationRequest)).toBe('AccountCreationRequest');
  });
});

describe('AccountCreationRequest', () => {
  it('should deserialize correctly', () => {
    const /** !AccountCreationRequest  */ accountcreationrequest1 = new AccountCreationRequest();
    accountcreationrequest1.setComplete(false);

    let accountcreationrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    accountcreationrequestDeserialized = deserialize(
        accountcreationrequest1.toArray(undefined));
    expect(accountcreationrequestDeserialized.toArray(undefined)).toEqual(accountcreationrequest1.toArray(undefined));

    // Verify fields.
    expect(accountcreationrequestDeserialized.getComplete()).toEqual(accountcreationrequest1.getComplete());

    // Verify includeLabel true
    // Verify serialized arrays.
    accountcreationrequestDeserialized = deserialize(
        accountcreationrequest1.toArray(true));
    expect(accountcreationrequestDeserialized.toArray(true)).toEqual(accountcreationrequest1.toArray(true));

    // Verify fields.
    expect(accountcreationrequestDeserialized.getComplete()).toEqual(accountcreationrequest1.getComplete());

    // Verify includeLabel false
    // Verify serialized arrays.
    accountcreationrequestDeserialized = new AccountCreationRequest(accountcreationrequest1.toArray(false), false);
    expect(accountcreationrequestDeserialized.toArray(false)).toEqual(accountcreationrequest1.toArray(false));

    // Verify fields.
    expect(accountcreationrequestDeserialized.getComplete()).toEqual(accountcreationrequest1.getComplete());
  });
});

describe('ActionRequest', () => {
  it('should deserialize correctly', () => {
    const /** !ActionRequest  */ actionrequest1 = new ActionRequest();
    actionrequest1.setAction(ActionType.ACTION_TYPE_UNKNOWN);

    let actionrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    actionrequestDeserialized = deserialize(
        actionrequest1.toArray(undefined));
    expect(actionrequestDeserialized.toArray(undefined)).toEqual(actionrequest1.toArray(undefined));

    // Verify fields.
    expect(actionrequestDeserialized.getAction()).toEqual(actionrequest1.getAction());

    // Verify includeLabel true
    // Verify serialized arrays.
    actionrequestDeserialized = deserialize(
        actionrequest1.toArray(true));
    expect(actionrequestDeserialized.toArray(true)).toEqual(actionrequest1.toArray(true));

    // Verify fields.
    expect(actionrequestDeserialized.getAction()).toEqual(actionrequest1.getAction());

    // Verify includeLabel false
    // Verify serialized arrays.
    actionrequestDeserialized = new ActionRequest(actionrequest1.toArray(false), false);
    expect(actionrequestDeserialized.toArray(false)).toEqual(actionrequest1.toArray(false));

    // Verify fields.
    expect(actionrequestDeserialized.getAction()).toEqual(actionrequest1.getAction());
  });
});

describe('AddPreferredSourceRequest', () => {
  it('should deserialize correctly', () => {
    const /** !AddPreferredSourceRequest  */ addpreferredsourcerequest1 = new AddPreferredSourceRequest();
    addpreferredsourcerequest1.setUnused(false);

    let addpreferredsourcerequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    addpreferredsourcerequestDeserialized = deserialize(
        addpreferredsourcerequest1.toArray(undefined));
    expect(addpreferredsourcerequestDeserialized.toArray(undefined)).toEqual(addpreferredsourcerequest1.toArray(undefined));

    // Verify fields.
    expect(addpreferredsourcerequestDeserialized.getUnused()).toEqual(addpreferredsourcerequest1.getUnused());

    // Verify includeLabel true
    // Verify serialized arrays.
    addpreferredsourcerequestDeserialized = deserialize(
        addpreferredsourcerequest1.toArray(true));
    expect(addpreferredsourcerequestDeserialized.toArray(true)).toEqual(addpreferredsourcerequest1.toArray(true));

    // Verify fields.
    expect(addpreferredsourcerequestDeserialized.getUnused()).toEqual(addpreferredsourcerequest1.getUnused());

    // Verify includeLabel false
    // Verify serialized arrays.
    addpreferredsourcerequestDeserialized = new AddPreferredSourceRequest(addpreferredsourcerequest1.toArray(false), false);
    expect(addpreferredsourcerequestDeserialized.toArray(false)).toEqual(addpreferredsourcerequest1.toArray(false));

    // Verify fields.
    expect(addpreferredsourcerequestDeserialized.getUnused()).toEqual(addpreferredsourcerequest1.getUnused());
  });
});

describe('AddPreferredSourceResponse', () => {
  it('should deserialize correctly', () => {
    const /** !AddPreferredSourceResponse  */ addpreferredsourceresponse1 = new AddPreferredSourceResponse();
    addpreferredsourceresponse1.setStatus(AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_UNSPECIFIED);
    addpreferredsourceresponse1.setSiteName('');

    let addpreferredsourceresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    addpreferredsourceresponseDeserialized = deserialize(
        addpreferredsourceresponse1.toArray(undefined));
    expect(addpreferredsourceresponseDeserialized.toArray(undefined)).toEqual(addpreferredsourceresponse1.toArray(undefined));

    // Verify fields.
    expect(addpreferredsourceresponseDeserialized.getStatus()).toEqual(addpreferredsourceresponse1.getStatus());
    expect(addpreferredsourceresponseDeserialized.getSiteName()).toEqual(addpreferredsourceresponse1.getSiteName());

    // Verify includeLabel true
    // Verify serialized arrays.
    addpreferredsourceresponseDeserialized = deserialize(
        addpreferredsourceresponse1.toArray(true));
    expect(addpreferredsourceresponseDeserialized.toArray(true)).toEqual(addpreferredsourceresponse1.toArray(true));

    // Verify fields.
    expect(addpreferredsourceresponseDeserialized.getStatus()).toEqual(addpreferredsourceresponse1.getStatus());
    expect(addpreferredsourceresponseDeserialized.getSiteName()).toEqual(addpreferredsourceresponse1.getSiteName());

    // Verify includeLabel false
    // Verify serialized arrays.
    addpreferredsourceresponseDeserialized = new AddPreferredSourceResponse(addpreferredsourceresponse1.toArray(false), false);
    expect(addpreferredsourceresponseDeserialized.toArray(false)).toEqual(addpreferredsourceresponse1.toArray(false));

    // Verify fields.
    expect(addpreferredsourceresponseDeserialized.getStatus()).toEqual(addpreferredsourceresponse1.getStatus());
    expect(addpreferredsourceresponseDeserialized.getSiteName()).toEqual(addpreferredsourceresponse1.getSiteName());
  });
});

describe('AlreadySubscribedResponse', () => {
  it('should deserialize correctly', () => {
    const /** !AlreadySubscribedResponse  */ alreadysubscribedresponse1 = new AlreadySubscribedResponse();
    alreadysubscribedresponse1.setSubscriberOrMember(false);
    alreadysubscribedresponse1.setLinkRequested(false);

    let alreadysubscribedresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    alreadysubscribedresponseDeserialized = deserialize(
        alreadysubscribedresponse1.toArray(undefined));
    expect(alreadysubscribedresponseDeserialized.toArray(undefined)).toEqual(alreadysubscribedresponse1.toArray(undefined));

    // Verify fields.
    expect(alreadysubscribedresponseDeserialized.getSubscriberOrMember()).toEqual(alreadysubscribedresponse1.getSubscriberOrMember());
    expect(alreadysubscribedresponseDeserialized.getLinkRequested()).toEqual(alreadysubscribedresponse1.getLinkRequested());

    // Verify includeLabel true
    // Verify serialized arrays.
    alreadysubscribedresponseDeserialized = deserialize(
        alreadysubscribedresponse1.toArray(true));
    expect(alreadysubscribedresponseDeserialized.toArray(true)).toEqual(alreadysubscribedresponse1.toArray(true));

    // Verify fields.
    expect(alreadysubscribedresponseDeserialized.getSubscriberOrMember()).toEqual(alreadysubscribedresponse1.getSubscriberOrMember());
    expect(alreadysubscribedresponseDeserialized.getLinkRequested()).toEqual(alreadysubscribedresponse1.getLinkRequested());

    // Verify includeLabel false
    // Verify serialized arrays.
    alreadysubscribedresponseDeserialized = new AlreadySubscribedResponse(alreadysubscribedresponse1.toArray(false), false);
    expect(alreadysubscribedresponseDeserialized.toArray(false)).toEqual(alreadysubscribedresponse1.toArray(false));

    // Verify fields.
    expect(alreadysubscribedresponseDeserialized.getSubscriberOrMember()).toEqual(alreadysubscribedresponse1.getSubscriberOrMember());
    expect(alreadysubscribedresponseDeserialized.getLinkRequested()).toEqual(alreadysubscribedresponse1.getLinkRequested());
  });
});

describe('AnalyticsContext', () => {
  it('should deserialize correctly', () => {
    const /** !AnalyticsContext  */ analyticscontext1 = new AnalyticsContext();
    analyticscontext1.setEmbedderOrigin('');
    analyticscontext1.setTransactionId('');
    analyticscontext1.setReferringOrigin('');
    analyticscontext1.setUtmSource('');
    analyticscontext1.setUtmCampaign('');
    analyticscontext1.setUtmMedium('');
    analyticscontext1.setSku('');
    analyticscontext1.setReadyToPay(false);
    analyticscontext1.setLabelList([]);
    analyticscontext1.setClientVersion('');
    analyticscontext1.setUrl('');
    const /** !Timestamp  */ timestamp1 = new Timestamp();
    timestamp1.setSeconds(0);
    timestamp1.setNanos(0);
    analyticscontext1.setClientTimestamp(timestamp1);
    analyticscontext1.setReaderSurfaceType(ReaderSurfaceType.READER_SURFACE_TYPE_UNSPECIFIED);
    analyticscontext1.setIntegrationVersion('');
    const /** !Timestamp  */ timestamp2 = new Timestamp();
    timestamp2.setSeconds(0);
    timestamp2.setNanos(0);
    analyticscontext1.setPageLoadBeginTimestamp(timestamp2);
    const /** !Duration  */ duration1 = new Duration();
    duration1.setSeconds(0);
    duration1.setNanos(0);
    analyticscontext1.setLoadEventStartDelay(duration1);
    const /** !Timestamp  */ timestamp3 = new Timestamp();
    timestamp3.setSeconds(0);
    timestamp3.setNanos(0);
    analyticscontext1.setRuntimeCreationTimestamp(timestamp3);
    analyticscontext1.setIsLockedContent(false);
    analyticscontext1.setUrlFromMarkup('');

    let analyticscontextDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    analyticscontextDeserialized = deserialize(
        analyticscontext1.toArray(undefined));
    expect(analyticscontextDeserialized.toArray(undefined)).toEqual(analyticscontext1.toArray(undefined));

    // Verify fields.
    expect(analyticscontextDeserialized.getEmbedderOrigin()).toEqual(analyticscontext1.getEmbedderOrigin());
    expect(analyticscontextDeserialized.getTransactionId()).toEqual(analyticscontext1.getTransactionId());
    expect(analyticscontextDeserialized.getReferringOrigin()).toEqual(analyticscontext1.getReferringOrigin());
    expect(analyticscontextDeserialized.getUtmSource()).toEqual(analyticscontext1.getUtmSource());
    expect(analyticscontextDeserialized.getUtmCampaign()).toEqual(analyticscontext1.getUtmCampaign());
    expect(analyticscontextDeserialized.getUtmMedium()).toEqual(analyticscontext1.getUtmMedium());
    expect(analyticscontextDeserialized.getSku()).toEqual(analyticscontext1.getSku());
    expect(analyticscontextDeserialized.getReadyToPay()).toEqual(analyticscontext1.getReadyToPay());
    expect(analyticscontextDeserialized.getLabelList()).toEqual(analyticscontext1.getLabelList());
    expect(analyticscontextDeserialized.getClientVersion()).toEqual(analyticscontext1.getClientVersion());
    expect(analyticscontextDeserialized.getUrl()).toEqual(analyticscontext1.getUrl());
    expect(analyticscontextDeserialized.getClientTimestamp()).toEqual(analyticscontext1.getClientTimestamp());
    expect(analyticscontextDeserialized.getReaderSurfaceType()).toEqual(analyticscontext1.getReaderSurfaceType());
    expect(analyticscontextDeserialized.getIntegrationVersion()).toEqual(analyticscontext1.getIntegrationVersion());
    expect(analyticscontextDeserialized.getPageLoadBeginTimestamp()).toEqual(analyticscontext1.getPageLoadBeginTimestamp());
    expect(analyticscontextDeserialized.getLoadEventStartDelay()).toEqual(analyticscontext1.getLoadEventStartDelay());
    expect(analyticscontextDeserialized.getRuntimeCreationTimestamp()).toEqual(analyticscontext1.getRuntimeCreationTimestamp());
    expect(analyticscontextDeserialized.getIsLockedContent()).toEqual(analyticscontext1.getIsLockedContent());
    expect(analyticscontextDeserialized.getUrlFromMarkup()).toEqual(analyticscontext1.getUrlFromMarkup());

    // Verify includeLabel true
    // Verify serialized arrays.
    analyticscontextDeserialized = deserialize(
        analyticscontext1.toArray(true));
    expect(analyticscontextDeserialized.toArray(true)).toEqual(analyticscontext1.toArray(true));

    // Verify fields.
    expect(analyticscontextDeserialized.getEmbedderOrigin()).toEqual(analyticscontext1.getEmbedderOrigin());
    expect(analyticscontextDeserialized.getTransactionId()).toEqual(analyticscontext1.getTransactionId());
    expect(analyticscontextDeserialized.getReferringOrigin()).toEqual(analyticscontext1.getReferringOrigin());
    expect(analyticscontextDeserialized.getUtmSource()).toEqual(analyticscontext1.getUtmSource());
    expect(analyticscontextDeserialized.getUtmCampaign()).toEqual(analyticscontext1.getUtmCampaign());
    expect(analyticscontextDeserialized.getUtmMedium()).toEqual(analyticscontext1.getUtmMedium());
    expect(analyticscontextDeserialized.getSku()).toEqual(analyticscontext1.getSku());
    expect(analyticscontextDeserialized.getReadyToPay()).toEqual(analyticscontext1.getReadyToPay());
    expect(analyticscontextDeserialized.getLabelList()).toEqual(analyticscontext1.getLabelList());
    expect(analyticscontextDeserialized.getClientVersion()).toEqual(analyticscontext1.getClientVersion());
    expect(analyticscontextDeserialized.getUrl()).toEqual(analyticscontext1.getUrl());
    expect(analyticscontextDeserialized.getClientTimestamp()).toEqual(analyticscontext1.getClientTimestamp());
    expect(analyticscontextDeserialized.getReaderSurfaceType()).toEqual(analyticscontext1.getReaderSurfaceType());
    expect(analyticscontextDeserialized.getIntegrationVersion()).toEqual(analyticscontext1.getIntegrationVersion());
    expect(analyticscontextDeserialized.getPageLoadBeginTimestamp()).toEqual(analyticscontext1.getPageLoadBeginTimestamp());
    expect(analyticscontextDeserialized.getLoadEventStartDelay()).toEqual(analyticscontext1.getLoadEventStartDelay());
    expect(analyticscontextDeserialized.getRuntimeCreationTimestamp()).toEqual(analyticscontext1.getRuntimeCreationTimestamp());
    expect(analyticscontextDeserialized.getIsLockedContent()).toEqual(analyticscontext1.getIsLockedContent());
    expect(analyticscontextDeserialized.getUrlFromMarkup()).toEqual(analyticscontext1.getUrlFromMarkup());

    // Verify includeLabel false
    // Verify serialized arrays.
    analyticscontextDeserialized = new AnalyticsContext(analyticscontext1.toArray(false), false);
    expect(analyticscontextDeserialized.toArray(false)).toEqual(analyticscontext1.toArray(false));

    // Verify fields.
    expect(analyticscontextDeserialized.getEmbedderOrigin()).toEqual(analyticscontext1.getEmbedderOrigin());
    expect(analyticscontextDeserialized.getTransactionId()).toEqual(analyticscontext1.getTransactionId());
    expect(analyticscontextDeserialized.getReferringOrigin()).toEqual(analyticscontext1.getReferringOrigin());
    expect(analyticscontextDeserialized.getUtmSource()).toEqual(analyticscontext1.getUtmSource());
    expect(analyticscontextDeserialized.getUtmCampaign()).toEqual(analyticscontext1.getUtmCampaign());
    expect(analyticscontextDeserialized.getUtmMedium()).toEqual(analyticscontext1.getUtmMedium());
    expect(analyticscontextDeserialized.getSku()).toEqual(analyticscontext1.getSku());
    expect(analyticscontextDeserialized.getReadyToPay()).toEqual(analyticscontext1.getReadyToPay());
    expect(analyticscontextDeserialized.getLabelList()).toEqual(analyticscontext1.getLabelList());
    expect(analyticscontextDeserialized.getClientVersion()).toEqual(analyticscontext1.getClientVersion());
    expect(analyticscontextDeserialized.getUrl()).toEqual(analyticscontext1.getUrl());
    expect(analyticscontextDeserialized.getClientTimestamp()).toEqual(analyticscontext1.getClientTimestamp());
    expect(analyticscontextDeserialized.getReaderSurfaceType()).toEqual(analyticscontext1.getReaderSurfaceType());
    expect(analyticscontextDeserialized.getIntegrationVersion()).toEqual(analyticscontext1.getIntegrationVersion());
    expect(analyticscontextDeserialized.getPageLoadBeginTimestamp()).toEqual(analyticscontext1.getPageLoadBeginTimestamp());
    expect(analyticscontextDeserialized.getLoadEventStartDelay()).toEqual(analyticscontext1.getLoadEventStartDelay());
    expect(analyticscontextDeserialized.getRuntimeCreationTimestamp()).toEqual(analyticscontext1.getRuntimeCreationTimestamp());
    expect(analyticscontextDeserialized.getIsLockedContent()).toEqual(analyticscontext1.getIsLockedContent());
    expect(analyticscontextDeserialized.getUrlFromMarkup()).toEqual(analyticscontext1.getUrlFromMarkup());
  });
});

describe('AnalyticsEventMeta', () => {
  it('should deserialize correctly', () => {
    const /** !AnalyticsEventMeta  */ analyticseventmeta1 = new AnalyticsEventMeta();
    analyticseventmeta1.setEventOriginator(EventOriginator.UNKNOWN_CLIENT);
    analyticseventmeta1.setIsFromUserAction(false);
    analyticseventmeta1.setConfigurationId('');

    let analyticseventmetaDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    analyticseventmetaDeserialized = deserialize(
        analyticseventmeta1.toArray(undefined));
    expect(analyticseventmetaDeserialized.toArray(undefined)).toEqual(analyticseventmeta1.toArray(undefined));

    // Verify fields.
    expect(analyticseventmetaDeserialized.getEventOriginator()).toEqual(analyticseventmeta1.getEventOriginator());
    expect(analyticseventmetaDeserialized.getIsFromUserAction()).toEqual(analyticseventmeta1.getIsFromUserAction());
    expect(analyticseventmetaDeserialized.getConfigurationId()).toEqual(analyticseventmeta1.getConfigurationId());

    // Verify includeLabel true
    // Verify serialized arrays.
    analyticseventmetaDeserialized = deserialize(
        analyticseventmeta1.toArray(true));
    expect(analyticseventmetaDeserialized.toArray(true)).toEqual(analyticseventmeta1.toArray(true));

    // Verify fields.
    expect(analyticseventmetaDeserialized.getEventOriginator()).toEqual(analyticseventmeta1.getEventOriginator());
    expect(analyticseventmetaDeserialized.getIsFromUserAction()).toEqual(analyticseventmeta1.getIsFromUserAction());
    expect(analyticseventmetaDeserialized.getConfigurationId()).toEqual(analyticseventmeta1.getConfigurationId());

    // Verify includeLabel false
    // Verify serialized arrays.
    analyticseventmetaDeserialized = new AnalyticsEventMeta(analyticseventmeta1.toArray(false), false);
    expect(analyticseventmetaDeserialized.toArray(false)).toEqual(analyticseventmeta1.toArray(false));

    // Verify fields.
    expect(analyticseventmetaDeserialized.getEventOriginator()).toEqual(analyticseventmeta1.getEventOriginator());
    expect(analyticseventmetaDeserialized.getIsFromUserAction()).toEqual(analyticseventmeta1.getIsFromUserAction());
    expect(analyticseventmetaDeserialized.getConfigurationId()).toEqual(analyticseventmeta1.getConfigurationId());
  });
});

describe('AnalyticsRequest', () => {
  it('should deserialize correctly', () => {
    const /** !AnalyticsRequest  */ analyticsrequest1 = new AnalyticsRequest();
    const /** !AnalyticsContext  */ analyticscontext1 = new AnalyticsContext();
    analyticscontext1.setEmbedderOrigin('');
    analyticscontext1.setTransactionId('');
    analyticscontext1.setReferringOrigin('');
    analyticscontext1.setUtmSource('');
    analyticscontext1.setUtmCampaign('');
    analyticscontext1.setUtmMedium('');
    analyticscontext1.setSku('');
    analyticscontext1.setReadyToPay(false);
    analyticscontext1.setLabelList([]);
    analyticscontext1.setClientVersion('');
    analyticscontext1.setUrl('');
    const /** !Timestamp  */ timestamp1 = new Timestamp();
    timestamp1.setSeconds(0);
    timestamp1.setNanos(0);
    analyticscontext1.setClientTimestamp(timestamp1);
    analyticscontext1.setReaderSurfaceType(ReaderSurfaceType.READER_SURFACE_TYPE_UNSPECIFIED);
    analyticscontext1.setIntegrationVersion('');
    const /** !Timestamp  */ timestamp2 = new Timestamp();
    timestamp2.setSeconds(0);
    timestamp2.setNanos(0);
    analyticscontext1.setPageLoadBeginTimestamp(timestamp2);
    const /** !Duration  */ duration1 = new Duration();
    duration1.setSeconds(0);
    duration1.setNanos(0);
    analyticscontext1.setLoadEventStartDelay(duration1);
    const /** !Timestamp  */ timestamp3 = new Timestamp();
    timestamp3.setSeconds(0);
    timestamp3.setNanos(0);
    analyticscontext1.setRuntimeCreationTimestamp(timestamp3);
    analyticscontext1.setIsLockedContent(false);
    analyticscontext1.setUrlFromMarkup('');
    analyticsrequest1.setContext(analyticscontext1);
    analyticsrequest1.setEvent(AnalyticsEvent.UNKNOWN);
    const /** !AnalyticsEventMeta  */ analyticseventmeta1 = new AnalyticsEventMeta();
    analyticseventmeta1.setEventOriginator(EventOriginator.UNKNOWN_CLIENT);
    analyticseventmeta1.setIsFromUserAction(false);
    analyticseventmeta1.setConfigurationId('');
    analyticsrequest1.setMeta(analyticseventmeta1);
    const /** !EventParams  */ eventparams1 = new EventParams();
    eventparams1.setSmartboxMessage('');
    eventparams1.setGpayTransactionId('');
    eventparams1.setHadLogged(false);
    eventparams1.setSku('');
    eventparams1.setOldTransactionId('');
    eventparams1.setIsUserRegistered(false);
    eventparams1.setSubscriptionFlow('');
    const /** !Timestamp  */ timestamp4 = new Timestamp();
    timestamp4.setSeconds(0);
    timestamp4.setNanos(0);
    eventparams1.setSubscriptionTimestamp(timestamp4);
    eventparams1.setCampaignId('');
    eventparams1.setLinkedPublicationsCount(0);
    eventparams1.setCtaMode(CtaMode.CTA_MODE_UNSPECIFIED);
    eventparams1.setOptInType(OptInType.OPT_IN_TYPE_UNSPECIFIED);
    eventparams1.setEmailValidationStatus(EmailValidationStatus.EMAIL_VALIDATION_STATUS_UNSPECIFIED);
    eventparams1.setGisMode(GisMode.GIS_MODE_UNSPECIFIED);
    eventparams1.setAddPreferredSourceStatus(AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_UNSPECIFIED);
    eventparams1.setCanonicalUrl('');
    eventparams1.setUvSiteChunk('');
    eventparams1.setPreferredSourcesInstallType(PreferredSourcesInstallType.PREFERRED_SOURCES_INSTALL_TYPE_UNSPECIFIED);
    eventparams1.setPreferredSourcesAddSourceTrigger(PreferredSourcesAddSourceTrigger.PREFERRED_SOURCES_ADD_SOURCE_TRIGGER_UNSPECIFIED);
    analyticsrequest1.setParams(eventparams1);

    let analyticsrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    analyticsrequestDeserialized = deserialize(
        analyticsrequest1.toArray(undefined));
    expect(analyticsrequestDeserialized.toArray(undefined)).toEqual(analyticsrequest1.toArray(undefined));

    // Verify fields.
    expect(analyticsrequestDeserialized.getContext()).toEqual(analyticsrequest1.getContext());
    expect(analyticsrequestDeserialized.getEvent()).toEqual(analyticsrequest1.getEvent());
    expect(analyticsrequestDeserialized.getMeta()).toEqual(analyticsrequest1.getMeta());
    expect(analyticsrequestDeserialized.getParams()).toEqual(analyticsrequest1.getParams());

    // Verify includeLabel true
    // Verify serialized arrays.
    analyticsrequestDeserialized = deserialize(
        analyticsrequest1.toArray(true));
    expect(analyticsrequestDeserialized.toArray(true)).toEqual(analyticsrequest1.toArray(true));

    // Verify fields.
    expect(analyticsrequestDeserialized.getContext()).toEqual(analyticsrequest1.getContext());
    expect(analyticsrequestDeserialized.getEvent()).toEqual(analyticsrequest1.getEvent());
    expect(analyticsrequestDeserialized.getMeta()).toEqual(analyticsrequest1.getMeta());
    expect(analyticsrequestDeserialized.getParams()).toEqual(analyticsrequest1.getParams());

    // Verify includeLabel false
    // Verify serialized arrays.
    analyticsrequestDeserialized = new AnalyticsRequest(analyticsrequest1.toArray(false), false);
    expect(analyticsrequestDeserialized.toArray(false)).toEqual(analyticsrequest1.toArray(false));

    // Verify fields.
    expect(analyticsrequestDeserialized.getContext()).toEqual(analyticsrequest1.getContext());
    expect(analyticsrequestDeserialized.getEvent()).toEqual(analyticsrequest1.getEvent());
    expect(analyticsrequestDeserialized.getMeta()).toEqual(analyticsrequest1.getMeta());
    expect(analyticsrequestDeserialized.getParams()).toEqual(analyticsrequest1.getParams());
  });
});

describe('AudienceActivityClientLogsRequest', () => {
  it('should deserialize correctly', () => {
    const /** !AudienceActivityClientLogsRequest  */ audienceactivityclientlogsrequest1 = new AudienceActivityClientLogsRequest();
    audienceactivityclientlogsrequest1.setEvent(AnalyticsEvent.UNKNOWN);

    let audienceactivityclientlogsrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    audienceactivityclientlogsrequestDeserialized = deserialize(
        audienceactivityclientlogsrequest1.toArray(undefined));
    expect(audienceactivityclientlogsrequestDeserialized.toArray(undefined)).toEqual(audienceactivityclientlogsrequest1.toArray(undefined));

    // Verify fields.
    expect(audienceactivityclientlogsrequestDeserialized.getEvent()).toEqual(audienceactivityclientlogsrequest1.getEvent());

    // Verify includeLabel true
    // Verify serialized arrays.
    audienceactivityclientlogsrequestDeserialized = deserialize(
        audienceactivityclientlogsrequest1.toArray(true));
    expect(audienceactivityclientlogsrequestDeserialized.toArray(true)).toEqual(audienceactivityclientlogsrequest1.toArray(true));

    // Verify fields.
    expect(audienceactivityclientlogsrequestDeserialized.getEvent()).toEqual(audienceactivityclientlogsrequest1.getEvent());

    // Verify includeLabel false
    // Verify serialized arrays.
    audienceactivityclientlogsrequestDeserialized = new AudienceActivityClientLogsRequest(audienceactivityclientlogsrequest1.toArray(false), false);
    expect(audienceactivityclientlogsrequestDeserialized.toArray(false)).toEqual(audienceactivityclientlogsrequest1.toArray(false));

    // Verify fields.
    expect(audienceactivityclientlogsrequestDeserialized.getEvent()).toEqual(audienceactivityclientlogsrequest1.getEvent());
  });
});

describe('CloseWindowRequest', () => {
  it('should deserialize correctly', () => {
    const /** !CloseWindowRequest  */ closewindowrequest1 = new CloseWindowRequest();
    closewindowrequest1.setUnused(false);

    let closewindowrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    closewindowrequestDeserialized = deserialize(
        closewindowrequest1.toArray(undefined));
    expect(closewindowrequestDeserialized.toArray(undefined)).toEqual(closewindowrequest1.toArray(undefined));

    // Verify fields.
    expect(closewindowrequestDeserialized.getUnused()).toEqual(closewindowrequest1.getUnused());

    // Verify includeLabel true
    // Verify serialized arrays.
    closewindowrequestDeserialized = deserialize(
        closewindowrequest1.toArray(true));
    expect(closewindowrequestDeserialized.toArray(true)).toEqual(closewindowrequest1.toArray(true));

    // Verify fields.
    expect(closewindowrequestDeserialized.getUnused()).toEqual(closewindowrequest1.getUnused());

    // Verify includeLabel false
    // Verify serialized arrays.
    closewindowrequestDeserialized = new CloseWindowRequest(closewindowrequest1.toArray(false), false);
    expect(closewindowrequestDeserialized.toArray(false)).toEqual(closewindowrequest1.toArray(false));

    // Verify fields.
    expect(closewindowrequestDeserialized.getUnused()).toEqual(closewindowrequest1.getUnused());
  });
});

describe('CompleteAudienceActionResponse', () => {
  it('should deserialize correctly', () => {
    const /** !CompleteAudienceActionResponse  */ completeaudienceactionresponse1 = new CompleteAudienceActionResponse();
    completeaudienceactionresponse1.setSwgUserToken('');
    completeaudienceactionresponse1.setActionCompleted(false);
    completeaudienceactionresponse1.setUserEmail('');
    completeaudienceactionresponse1.setAlreadyCompleted(false);
    completeaudienceactionresponse1.setDisplayName('');
    completeaudienceactionresponse1.setGivenName('');
    completeaudienceactionresponse1.setFamilyName('');
    completeaudienceactionresponse1.setTermsAndConditionsConsent(false);

    let completeaudienceactionresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    completeaudienceactionresponseDeserialized = deserialize(
        completeaudienceactionresponse1.toArray(undefined));
    expect(completeaudienceactionresponseDeserialized.toArray(undefined)).toEqual(completeaudienceactionresponse1.toArray(undefined));

    // Verify fields.
    expect(completeaudienceactionresponseDeserialized.getSwgUserToken()).toEqual(completeaudienceactionresponse1.getSwgUserToken());
    expect(completeaudienceactionresponseDeserialized.getActionCompleted()).toEqual(completeaudienceactionresponse1.getActionCompleted());
    expect(completeaudienceactionresponseDeserialized.getUserEmail()).toEqual(completeaudienceactionresponse1.getUserEmail());
    expect(completeaudienceactionresponseDeserialized.getAlreadyCompleted()).toEqual(completeaudienceactionresponse1.getAlreadyCompleted());
    expect(completeaudienceactionresponseDeserialized.getDisplayName()).toEqual(completeaudienceactionresponse1.getDisplayName());
    expect(completeaudienceactionresponseDeserialized.getGivenName()).toEqual(completeaudienceactionresponse1.getGivenName());
    expect(completeaudienceactionresponseDeserialized.getFamilyName()).toEqual(completeaudienceactionresponse1.getFamilyName());
    expect(completeaudienceactionresponseDeserialized.getTermsAndConditionsConsent()).toEqual(completeaudienceactionresponse1.getTermsAndConditionsConsent());

    // Verify includeLabel true
    // Verify serialized arrays.
    completeaudienceactionresponseDeserialized = deserialize(
        completeaudienceactionresponse1.toArray(true));
    expect(completeaudienceactionresponseDeserialized.toArray(true)).toEqual(completeaudienceactionresponse1.toArray(true));

    // Verify fields.
    expect(completeaudienceactionresponseDeserialized.getSwgUserToken()).toEqual(completeaudienceactionresponse1.getSwgUserToken());
    expect(completeaudienceactionresponseDeserialized.getActionCompleted()).toEqual(completeaudienceactionresponse1.getActionCompleted());
    expect(completeaudienceactionresponseDeserialized.getUserEmail()).toEqual(completeaudienceactionresponse1.getUserEmail());
    expect(completeaudienceactionresponseDeserialized.getAlreadyCompleted()).toEqual(completeaudienceactionresponse1.getAlreadyCompleted());
    expect(completeaudienceactionresponseDeserialized.getDisplayName()).toEqual(completeaudienceactionresponse1.getDisplayName());
    expect(completeaudienceactionresponseDeserialized.getGivenName()).toEqual(completeaudienceactionresponse1.getGivenName());
    expect(completeaudienceactionresponseDeserialized.getFamilyName()).toEqual(completeaudienceactionresponse1.getFamilyName());
    expect(completeaudienceactionresponseDeserialized.getTermsAndConditionsConsent()).toEqual(completeaudienceactionresponse1.getTermsAndConditionsConsent());

    // Verify includeLabel false
    // Verify serialized arrays.
    completeaudienceactionresponseDeserialized = new CompleteAudienceActionResponse(completeaudienceactionresponse1.toArray(false), false);
    expect(completeaudienceactionresponseDeserialized.toArray(false)).toEqual(completeaudienceactionresponse1.toArray(false));

    // Verify fields.
    expect(completeaudienceactionresponseDeserialized.getSwgUserToken()).toEqual(completeaudienceactionresponse1.getSwgUserToken());
    expect(completeaudienceactionresponseDeserialized.getActionCompleted()).toEqual(completeaudienceactionresponse1.getActionCompleted());
    expect(completeaudienceactionresponseDeserialized.getUserEmail()).toEqual(completeaudienceactionresponse1.getUserEmail());
    expect(completeaudienceactionresponseDeserialized.getAlreadyCompleted()).toEqual(completeaudienceactionresponse1.getAlreadyCompleted());
    expect(completeaudienceactionresponseDeserialized.getDisplayName()).toEqual(completeaudienceactionresponse1.getDisplayName());
    expect(completeaudienceactionresponseDeserialized.getGivenName()).toEqual(completeaudienceactionresponse1.getGivenName());
    expect(completeaudienceactionresponseDeserialized.getFamilyName()).toEqual(completeaudienceactionresponse1.getFamilyName());
    expect(completeaudienceactionresponseDeserialized.getTermsAndConditionsConsent()).toEqual(completeaudienceactionresponse1.getTermsAndConditionsConsent());
  });
});

describe('Duration', () => {
  it('should deserialize correctly', () => {
    const /** !Duration  */ duration1 = new Duration();
    duration1.setSeconds(0);
    duration1.setNanos(0);

    let durationDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    durationDeserialized = deserialize(
        duration1.toArray(undefined));
    expect(durationDeserialized.toArray(undefined)).toEqual(duration1.toArray(undefined));

    // Verify fields.
    expect(durationDeserialized.getSeconds()).toEqual(duration1.getSeconds());
    expect(durationDeserialized.getNanos()).toEqual(duration1.getNanos());

    // Verify includeLabel true
    // Verify serialized arrays.
    durationDeserialized = deserialize(
        duration1.toArray(true));
    expect(durationDeserialized.toArray(true)).toEqual(duration1.toArray(true));

    // Verify fields.
    expect(durationDeserialized.getSeconds()).toEqual(duration1.getSeconds());
    expect(durationDeserialized.getNanos()).toEqual(duration1.getNanos());

    // Verify includeLabel false
    // Verify serialized arrays.
    durationDeserialized = new Duration(duration1.toArray(false), false);
    expect(durationDeserialized.toArray(false)).toEqual(duration1.toArray(false));

    // Verify fields.
    expect(durationDeserialized.getSeconds()).toEqual(duration1.getSeconds());
    expect(durationDeserialized.getNanos()).toEqual(duration1.getNanos());
  });
});

describe('ElementCoordinates', () => {
  it('should deserialize correctly', () => {
    const /** !ElementCoordinates  */ elementcoordinates1 = new ElementCoordinates();
    elementcoordinates1.setId('');
    elementcoordinates1.setLeft(0);
    elementcoordinates1.setTop(0);
    elementcoordinates1.setWidth(0);
    elementcoordinates1.setHeight(0);
    elementcoordinates1.setDisabled(false);

    let elementcoordinatesDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    elementcoordinatesDeserialized = deserialize(
        elementcoordinates1.toArray(undefined));
    expect(elementcoordinatesDeserialized.toArray(undefined)).toEqual(elementcoordinates1.toArray(undefined));

    // Verify fields.
    expect(elementcoordinatesDeserialized.getId()).toEqual(elementcoordinates1.getId());
    expect(elementcoordinatesDeserialized.getLeft()).toEqual(elementcoordinates1.getLeft());
    expect(elementcoordinatesDeserialized.getTop()).toEqual(elementcoordinates1.getTop());
    expect(elementcoordinatesDeserialized.getWidth()).toEqual(elementcoordinates1.getWidth());
    expect(elementcoordinatesDeserialized.getHeight()).toEqual(elementcoordinates1.getHeight());
    expect(elementcoordinatesDeserialized.getDisabled()).toEqual(elementcoordinates1.getDisabled());

    // Verify includeLabel true
    // Verify serialized arrays.
    elementcoordinatesDeserialized = deserialize(
        elementcoordinates1.toArray(true));
    expect(elementcoordinatesDeserialized.toArray(true)).toEqual(elementcoordinates1.toArray(true));

    // Verify fields.
    expect(elementcoordinatesDeserialized.getId()).toEqual(elementcoordinates1.getId());
    expect(elementcoordinatesDeserialized.getLeft()).toEqual(elementcoordinates1.getLeft());
    expect(elementcoordinatesDeserialized.getTop()).toEqual(elementcoordinates1.getTop());
    expect(elementcoordinatesDeserialized.getWidth()).toEqual(elementcoordinates1.getWidth());
    expect(elementcoordinatesDeserialized.getHeight()).toEqual(elementcoordinates1.getHeight());
    expect(elementcoordinatesDeserialized.getDisabled()).toEqual(elementcoordinates1.getDisabled());

    // Verify includeLabel false
    // Verify serialized arrays.
    elementcoordinatesDeserialized = new ElementCoordinates(elementcoordinates1.toArray(false), false);
    expect(elementcoordinatesDeserialized.toArray(false)).toEqual(elementcoordinates1.toArray(false));

    // Verify fields.
    expect(elementcoordinatesDeserialized.getId()).toEqual(elementcoordinates1.getId());
    expect(elementcoordinatesDeserialized.getLeft()).toEqual(elementcoordinates1.getLeft());
    expect(elementcoordinatesDeserialized.getTop()).toEqual(elementcoordinates1.getTop());
    expect(elementcoordinatesDeserialized.getWidth()).toEqual(elementcoordinates1.getWidth());
    expect(elementcoordinatesDeserialized.getHeight()).toEqual(elementcoordinates1.getHeight());
    expect(elementcoordinatesDeserialized.getDisabled()).toEqual(elementcoordinates1.getDisabled());
  });
});

describe('EntitlementJwt', () => {
  it('should deserialize correctly', () => {
    const /** !EntitlementJwt  */ entitlementjwt1 = new EntitlementJwt();
    entitlementjwt1.setJwt('');
    entitlementjwt1.setSource('');

    let entitlementjwtDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    entitlementjwtDeserialized = deserialize(
        entitlementjwt1.toArray(undefined));
    expect(entitlementjwtDeserialized.toArray(undefined)).toEqual(entitlementjwt1.toArray(undefined));

    // Verify fields.
    expect(entitlementjwtDeserialized.getJwt()).toEqual(entitlementjwt1.getJwt());
    expect(entitlementjwtDeserialized.getSource()).toEqual(entitlementjwt1.getSource());

    // Verify includeLabel true
    // Verify serialized arrays.
    entitlementjwtDeserialized = deserialize(
        entitlementjwt1.toArray(true));
    expect(entitlementjwtDeserialized.toArray(true)).toEqual(entitlementjwt1.toArray(true));

    // Verify fields.
    expect(entitlementjwtDeserialized.getJwt()).toEqual(entitlementjwt1.getJwt());
    expect(entitlementjwtDeserialized.getSource()).toEqual(entitlementjwt1.getSource());

    // Verify includeLabel false
    // Verify serialized arrays.
    entitlementjwtDeserialized = new EntitlementJwt(entitlementjwt1.toArray(false), false);
    expect(entitlementjwtDeserialized.toArray(false)).toEqual(entitlementjwt1.toArray(false));

    // Verify fields.
    expect(entitlementjwtDeserialized.getJwt()).toEqual(entitlementjwt1.getJwt());
    expect(entitlementjwtDeserialized.getSource()).toEqual(entitlementjwt1.getSource());
  });
});

describe('EntitlementsRequest', () => {
  it('should deserialize correctly', () => {
    const /** !EntitlementsRequest  */ entitlementsrequest1 = new EntitlementsRequest();
    const /** !EntitlementJwt  */ entitlementjwt1 = new EntitlementJwt();
    entitlementjwt1.setJwt('');
    entitlementjwt1.setSource('');
    entitlementsrequest1.setUsedEntitlement(entitlementjwt1);
    const /** !Timestamp  */ timestamp1 = new Timestamp();
    timestamp1.setSeconds(0);
    timestamp1.setNanos(0);
    entitlementsrequest1.setClientEventTime(timestamp1);
    entitlementsrequest1.setEntitlementSource(EntitlementSource.UNKNOWN_ENTITLEMENT_SOURCE);
    entitlementsrequest1.setEntitlementResult(EntitlementResult.UNKNOWN_ENTITLEMENT_RESULT);
    entitlementsrequest1.setToken('');
    entitlementsrequest1.setIsUserRegistered(false);
    const /** !Timestamp  */ timestamp2 = new Timestamp();
    timestamp2.setSeconds(0);
    timestamp2.setNanos(0);
    entitlementsrequest1.setSubscriptionTimestamp(timestamp2);

    let entitlementsrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    entitlementsrequestDeserialized = deserialize(
        entitlementsrequest1.toArray(undefined));
    expect(entitlementsrequestDeserialized.toArray(undefined)).toEqual(entitlementsrequest1.toArray(undefined));

    // Verify fields.
    expect(entitlementsrequestDeserialized.getUsedEntitlement()).toEqual(entitlementsrequest1.getUsedEntitlement());
    expect(entitlementsrequestDeserialized.getClientEventTime()).toEqual(entitlementsrequest1.getClientEventTime());
    expect(entitlementsrequestDeserialized.getEntitlementSource()).toEqual(entitlementsrequest1.getEntitlementSource());
    expect(entitlementsrequestDeserialized.getEntitlementResult()).toEqual(entitlementsrequest1.getEntitlementResult());
    expect(entitlementsrequestDeserialized.getToken()).toEqual(entitlementsrequest1.getToken());
    expect(entitlementsrequestDeserialized.getIsUserRegistered()).toEqual(entitlementsrequest1.getIsUserRegistered());
    expect(entitlementsrequestDeserialized.getSubscriptionTimestamp()).toEqual(entitlementsrequest1.getSubscriptionTimestamp());

    // Verify includeLabel true
    // Verify serialized arrays.
    entitlementsrequestDeserialized = deserialize(
        entitlementsrequest1.toArray(true));
    expect(entitlementsrequestDeserialized.toArray(true)).toEqual(entitlementsrequest1.toArray(true));

    // Verify fields.
    expect(entitlementsrequestDeserialized.getUsedEntitlement()).toEqual(entitlementsrequest1.getUsedEntitlement());
    expect(entitlementsrequestDeserialized.getClientEventTime()).toEqual(entitlementsrequest1.getClientEventTime());
    expect(entitlementsrequestDeserialized.getEntitlementSource()).toEqual(entitlementsrequest1.getEntitlementSource());
    expect(entitlementsrequestDeserialized.getEntitlementResult()).toEqual(entitlementsrequest1.getEntitlementResult());
    expect(entitlementsrequestDeserialized.getToken()).toEqual(entitlementsrequest1.getToken());
    expect(entitlementsrequestDeserialized.getIsUserRegistered()).toEqual(entitlementsrequest1.getIsUserRegistered());
    expect(entitlementsrequestDeserialized.getSubscriptionTimestamp()).toEqual(entitlementsrequest1.getSubscriptionTimestamp());

    // Verify includeLabel false
    // Verify serialized arrays.
    entitlementsrequestDeserialized = new EntitlementsRequest(entitlementsrequest1.toArray(false), false);
    expect(entitlementsrequestDeserialized.toArray(false)).toEqual(entitlementsrequest1.toArray(false));

    // Verify fields.
    expect(entitlementsrequestDeserialized.getUsedEntitlement()).toEqual(entitlementsrequest1.getUsedEntitlement());
    expect(entitlementsrequestDeserialized.getClientEventTime()).toEqual(entitlementsrequest1.getClientEventTime());
    expect(entitlementsrequestDeserialized.getEntitlementSource()).toEqual(entitlementsrequest1.getEntitlementSource());
    expect(entitlementsrequestDeserialized.getEntitlementResult()).toEqual(entitlementsrequest1.getEntitlementResult());
    expect(entitlementsrequestDeserialized.getToken()).toEqual(entitlementsrequest1.getToken());
    expect(entitlementsrequestDeserialized.getIsUserRegistered()).toEqual(entitlementsrequest1.getIsUserRegistered());
    expect(entitlementsrequestDeserialized.getSubscriptionTimestamp()).toEqual(entitlementsrequest1.getSubscriptionTimestamp());
  });
});

describe('EntitlementsResponse', () => {
  it('should deserialize correctly', () => {
    const /** !EntitlementsResponse  */ entitlementsresponse1 = new EntitlementsResponse();
    entitlementsresponse1.setJwt('');
    entitlementsresponse1.setSwgUserToken('');

    let entitlementsresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    entitlementsresponseDeserialized = deserialize(
        entitlementsresponse1.toArray(undefined));
    expect(entitlementsresponseDeserialized.toArray(undefined)).toEqual(entitlementsresponse1.toArray(undefined));

    // Verify fields.
    expect(entitlementsresponseDeserialized.getJwt()).toEqual(entitlementsresponse1.getJwt());
    expect(entitlementsresponseDeserialized.getSwgUserToken()).toEqual(entitlementsresponse1.getSwgUserToken());

    // Verify includeLabel true
    // Verify serialized arrays.
    entitlementsresponseDeserialized = deserialize(
        entitlementsresponse1.toArray(true));
    expect(entitlementsresponseDeserialized.toArray(true)).toEqual(entitlementsresponse1.toArray(true));

    // Verify fields.
    expect(entitlementsresponseDeserialized.getJwt()).toEqual(entitlementsresponse1.getJwt());
    expect(entitlementsresponseDeserialized.getSwgUserToken()).toEqual(entitlementsresponse1.getSwgUserToken());

    // Verify includeLabel false
    // Verify serialized arrays.
    entitlementsresponseDeserialized = new EntitlementsResponse(entitlementsresponse1.toArray(false), false);
    expect(entitlementsresponseDeserialized.toArray(false)).toEqual(entitlementsresponse1.toArray(false));

    // Verify fields.
    expect(entitlementsresponseDeserialized.getJwt()).toEqual(entitlementsresponse1.getJwt());
    expect(entitlementsresponseDeserialized.getSwgUserToken()).toEqual(entitlementsresponse1.getSwgUserToken());
  });
});

describe('EventParams', () => {
  it('should deserialize correctly', () => {
    const /** !EventParams  */ eventparams1 = new EventParams();
    eventparams1.setSmartboxMessage('');
    eventparams1.setGpayTransactionId('');
    eventparams1.setHadLogged(false);
    eventparams1.setSku('');
    eventparams1.setOldTransactionId('');
    eventparams1.setIsUserRegistered(false);
    eventparams1.setSubscriptionFlow('');
    const /** !Timestamp  */ timestamp1 = new Timestamp();
    timestamp1.setSeconds(0);
    timestamp1.setNanos(0);
    eventparams1.setSubscriptionTimestamp(timestamp1);
    eventparams1.setCampaignId('');
    eventparams1.setLinkedPublicationsCount(0);
    eventparams1.setCtaMode(CtaMode.CTA_MODE_UNSPECIFIED);
    eventparams1.setOptInType(OptInType.OPT_IN_TYPE_UNSPECIFIED);
    eventparams1.setEmailValidationStatus(EmailValidationStatus.EMAIL_VALIDATION_STATUS_UNSPECIFIED);
    eventparams1.setGisMode(GisMode.GIS_MODE_UNSPECIFIED);
    eventparams1.setAddPreferredSourceStatus(AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_UNSPECIFIED);
    eventparams1.setCanonicalUrl('');
    eventparams1.setUvSiteChunk('');
    eventparams1.setPreferredSourcesInstallType(PreferredSourcesInstallType.PREFERRED_SOURCES_INSTALL_TYPE_UNSPECIFIED);
    eventparams1.setPreferredSourcesAddSourceTrigger(PreferredSourcesAddSourceTrigger.PREFERRED_SOURCES_ADD_SOURCE_TRIGGER_UNSPECIFIED);

    let eventparamsDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    eventparamsDeserialized = deserialize(
        eventparams1.toArray(undefined));
    expect(eventparamsDeserialized.toArray(undefined)).toEqual(eventparams1.toArray(undefined));

    // Verify fields.
    expect(eventparamsDeserialized.getSmartboxMessage()).toEqual(eventparams1.getSmartboxMessage());
    expect(eventparamsDeserialized.getGpayTransactionId()).toEqual(eventparams1.getGpayTransactionId());
    expect(eventparamsDeserialized.getHadLogged()).toEqual(eventparams1.getHadLogged());
    expect(eventparamsDeserialized.getSku()).toEqual(eventparams1.getSku());
    expect(eventparamsDeserialized.getOldTransactionId()).toEqual(eventparams1.getOldTransactionId());
    expect(eventparamsDeserialized.getIsUserRegistered()).toEqual(eventparams1.getIsUserRegistered());
    expect(eventparamsDeserialized.getSubscriptionFlow()).toEqual(eventparams1.getSubscriptionFlow());
    expect(eventparamsDeserialized.getSubscriptionTimestamp()).toEqual(eventparams1.getSubscriptionTimestamp());
    expect(eventparamsDeserialized.getCampaignId()).toEqual(eventparams1.getCampaignId());
    expect(eventparamsDeserialized.getLinkedPublicationsCount()).toEqual(eventparams1.getLinkedPublicationsCount());
    expect(eventparamsDeserialized.getCtaMode()).toEqual(eventparams1.getCtaMode());
    expect(eventparamsDeserialized.getOptInType()).toEqual(eventparams1.getOptInType());
    expect(eventparamsDeserialized.getEmailValidationStatus()).toEqual(eventparams1.getEmailValidationStatus());
    expect(eventparamsDeserialized.getGisMode()).toEqual(eventparams1.getGisMode());
    expect(eventparamsDeserialized.getAddPreferredSourceStatus()).toEqual(eventparams1.getAddPreferredSourceStatus());
    expect(eventparamsDeserialized.getCanonicalUrl()).toEqual(eventparams1.getCanonicalUrl());
    expect(eventparamsDeserialized.getUvSiteChunk()).toEqual(eventparams1.getUvSiteChunk());
    expect(eventparamsDeserialized.getPreferredSourcesInstallType()).toEqual(eventparams1.getPreferredSourcesInstallType());
    expect(eventparamsDeserialized.getPreferredSourcesAddSourceTrigger()).toEqual(eventparams1.getPreferredSourcesAddSourceTrigger());

    // Verify includeLabel true
    // Verify serialized arrays.
    eventparamsDeserialized = deserialize(
        eventparams1.toArray(true));
    expect(eventparamsDeserialized.toArray(true)).toEqual(eventparams1.toArray(true));

    // Verify fields.
    expect(eventparamsDeserialized.getSmartboxMessage()).toEqual(eventparams1.getSmartboxMessage());
    expect(eventparamsDeserialized.getGpayTransactionId()).toEqual(eventparams1.getGpayTransactionId());
    expect(eventparamsDeserialized.getHadLogged()).toEqual(eventparams1.getHadLogged());
    expect(eventparamsDeserialized.getSku()).toEqual(eventparams1.getSku());
    expect(eventparamsDeserialized.getOldTransactionId()).toEqual(eventparams1.getOldTransactionId());
    expect(eventparamsDeserialized.getIsUserRegistered()).toEqual(eventparams1.getIsUserRegistered());
    expect(eventparamsDeserialized.getSubscriptionFlow()).toEqual(eventparams1.getSubscriptionFlow());
    expect(eventparamsDeserialized.getSubscriptionTimestamp()).toEqual(eventparams1.getSubscriptionTimestamp());
    expect(eventparamsDeserialized.getCampaignId()).toEqual(eventparams1.getCampaignId());
    expect(eventparamsDeserialized.getLinkedPublicationsCount()).toEqual(eventparams1.getLinkedPublicationsCount());
    expect(eventparamsDeserialized.getCtaMode()).toEqual(eventparams1.getCtaMode());
    expect(eventparamsDeserialized.getOptInType()).toEqual(eventparams1.getOptInType());
    expect(eventparamsDeserialized.getEmailValidationStatus()).toEqual(eventparams1.getEmailValidationStatus());
    expect(eventparamsDeserialized.getGisMode()).toEqual(eventparams1.getGisMode());
    expect(eventparamsDeserialized.getAddPreferredSourceStatus()).toEqual(eventparams1.getAddPreferredSourceStatus());
    expect(eventparamsDeserialized.getCanonicalUrl()).toEqual(eventparams1.getCanonicalUrl());
    expect(eventparamsDeserialized.getUvSiteChunk()).toEqual(eventparams1.getUvSiteChunk());
    expect(eventparamsDeserialized.getPreferredSourcesInstallType()).toEqual(eventparams1.getPreferredSourcesInstallType());
    expect(eventparamsDeserialized.getPreferredSourcesAddSourceTrigger()).toEqual(eventparams1.getPreferredSourcesAddSourceTrigger());

    // Verify includeLabel false
    // Verify serialized arrays.
    eventparamsDeserialized = new EventParams(eventparams1.toArray(false), false);
    expect(eventparamsDeserialized.toArray(false)).toEqual(eventparams1.toArray(false));

    // Verify fields.
    expect(eventparamsDeserialized.getSmartboxMessage()).toEqual(eventparams1.getSmartboxMessage());
    expect(eventparamsDeserialized.getGpayTransactionId()).toEqual(eventparams1.getGpayTransactionId());
    expect(eventparamsDeserialized.getHadLogged()).toEqual(eventparams1.getHadLogged());
    expect(eventparamsDeserialized.getSku()).toEqual(eventparams1.getSku());
    expect(eventparamsDeserialized.getOldTransactionId()).toEqual(eventparams1.getOldTransactionId());
    expect(eventparamsDeserialized.getIsUserRegistered()).toEqual(eventparams1.getIsUserRegistered());
    expect(eventparamsDeserialized.getSubscriptionFlow()).toEqual(eventparams1.getSubscriptionFlow());
    expect(eventparamsDeserialized.getSubscriptionTimestamp()).toEqual(eventparams1.getSubscriptionTimestamp());
    expect(eventparamsDeserialized.getCampaignId()).toEqual(eventparams1.getCampaignId());
    expect(eventparamsDeserialized.getLinkedPublicationsCount()).toEqual(eventparams1.getLinkedPublicationsCount());
    expect(eventparamsDeserialized.getCtaMode()).toEqual(eventparams1.getCtaMode());
    expect(eventparamsDeserialized.getOptInType()).toEqual(eventparams1.getOptInType());
    expect(eventparamsDeserialized.getEmailValidationStatus()).toEqual(eventparams1.getEmailValidationStatus());
    expect(eventparamsDeserialized.getGisMode()).toEqual(eventparams1.getGisMode());
    expect(eventparamsDeserialized.getAddPreferredSourceStatus()).toEqual(eventparams1.getAddPreferredSourceStatus());
    expect(eventparamsDeserialized.getCanonicalUrl()).toEqual(eventparams1.getCanonicalUrl());
    expect(eventparamsDeserialized.getUvSiteChunk()).toEqual(eventparams1.getUvSiteChunk());
    expect(eventparamsDeserialized.getPreferredSourcesInstallType()).toEqual(eventparams1.getPreferredSourcesInstallType());
    expect(eventparamsDeserialized.getPreferredSourcesAddSourceTrigger()).toEqual(eventparams1.getPreferredSourcesAddSourceTrigger());
  });
});

describe('FinishedLoggingResponse', () => {
  it('should deserialize correctly', () => {
    const /** !FinishedLoggingResponse  */ finishedloggingresponse1 = new FinishedLoggingResponse();
    finishedloggingresponse1.setComplete(false);
    finishedloggingresponse1.setError('');

    let finishedloggingresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    finishedloggingresponseDeserialized = deserialize(
        finishedloggingresponse1.toArray(undefined));
    expect(finishedloggingresponseDeserialized.toArray(undefined)).toEqual(finishedloggingresponse1.toArray(undefined));

    // Verify fields.
    expect(finishedloggingresponseDeserialized.getComplete()).toEqual(finishedloggingresponse1.getComplete());
    expect(finishedloggingresponseDeserialized.getError()).toEqual(finishedloggingresponse1.getError());

    // Verify includeLabel true
    // Verify serialized arrays.
    finishedloggingresponseDeserialized = deserialize(
        finishedloggingresponse1.toArray(true));
    expect(finishedloggingresponseDeserialized.toArray(true)).toEqual(finishedloggingresponse1.toArray(true));

    // Verify fields.
    expect(finishedloggingresponseDeserialized.getComplete()).toEqual(finishedloggingresponse1.getComplete());
    expect(finishedloggingresponseDeserialized.getError()).toEqual(finishedloggingresponse1.getError());

    // Verify includeLabel false
    // Verify serialized arrays.
    finishedloggingresponseDeserialized = new FinishedLoggingResponse(finishedloggingresponse1.toArray(false), false);
    expect(finishedloggingresponseDeserialized.toArray(false)).toEqual(finishedloggingresponse1.toArray(false));

    // Verify fields.
    expect(finishedloggingresponseDeserialized.getComplete()).toEqual(finishedloggingresponse1.getComplete());
    expect(finishedloggingresponseDeserialized.getError()).toEqual(finishedloggingresponse1.getError());
  });
});

describe('GisSignIn', () => {
  it('should deserialize correctly', () => {
    const /** !GisSignIn  */ gissignin1 = new GisSignIn();
    gissignin1.setSwgUserToken('');

    let gissigninDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    gissigninDeserialized = deserialize(
        gissignin1.toArray(undefined));
    expect(gissigninDeserialized.toArray(undefined)).toEqual(gissignin1.toArray(undefined));

    // Verify fields.
    expect(gissigninDeserialized.getSwgUserToken()).toEqual(gissignin1.getSwgUserToken());

    // Verify includeLabel true
    // Verify serialized arrays.
    gissigninDeserialized = deserialize(
        gissignin1.toArray(true));
    expect(gissigninDeserialized.toArray(true)).toEqual(gissignin1.toArray(true));

    // Verify fields.
    expect(gissigninDeserialized.getSwgUserToken()).toEqual(gissignin1.getSwgUserToken());

    // Verify includeLabel false
    // Verify serialized arrays.
    gissigninDeserialized = new GisSignIn(gissignin1.toArray(false), false);
    expect(gissigninDeserialized.toArray(false)).toEqual(gissignin1.toArray(false));

    // Verify fields.
    expect(gissigninDeserialized.getSwgUserToken()).toEqual(gissignin1.getSwgUserToken());
  });
});

describe('LinkSaveTokenRequest', () => {
  it('should deserialize correctly', () => {
    const /** !LinkSaveTokenRequest  */ linksavetokenrequest1 = new LinkSaveTokenRequest();
    linksavetokenrequest1.setAuthCode('');
    linksavetokenrequest1.setToken('');

    let linksavetokenrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    linksavetokenrequestDeserialized = deserialize(
        linksavetokenrequest1.toArray(undefined));
    expect(linksavetokenrequestDeserialized.toArray(undefined)).toEqual(linksavetokenrequest1.toArray(undefined));

    // Verify fields.
    expect(linksavetokenrequestDeserialized.getAuthCode()).toEqual(linksavetokenrequest1.getAuthCode());
    expect(linksavetokenrequestDeserialized.getToken()).toEqual(linksavetokenrequest1.getToken());

    // Verify includeLabel true
    // Verify serialized arrays.
    linksavetokenrequestDeserialized = deserialize(
        linksavetokenrequest1.toArray(true));
    expect(linksavetokenrequestDeserialized.toArray(true)).toEqual(linksavetokenrequest1.toArray(true));

    // Verify fields.
    expect(linksavetokenrequestDeserialized.getAuthCode()).toEqual(linksavetokenrequest1.getAuthCode());
    expect(linksavetokenrequestDeserialized.getToken()).toEqual(linksavetokenrequest1.getToken());

    // Verify includeLabel false
    // Verify serialized arrays.
    linksavetokenrequestDeserialized = new LinkSaveTokenRequest(linksavetokenrequest1.toArray(false), false);
    expect(linksavetokenrequestDeserialized.toArray(false)).toEqual(linksavetokenrequest1.toArray(false));

    // Verify fields.
    expect(linksavetokenrequestDeserialized.getAuthCode()).toEqual(linksavetokenrequest1.getAuthCode());
    expect(linksavetokenrequestDeserialized.getToken()).toEqual(linksavetokenrequest1.getToken());
  });
});

describe('LinkingInfoResponse', () => {
  it('should deserialize correctly', () => {
    const /** !LinkingInfoResponse  */ linkinginforesponse1 = new LinkingInfoResponse();
    linkinginforesponse1.setRequested(false);

    let linkinginforesponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    linkinginforesponseDeserialized = deserialize(
        linkinginforesponse1.toArray(undefined));
    expect(linkinginforesponseDeserialized.toArray(undefined)).toEqual(linkinginforesponse1.toArray(undefined));

    // Verify fields.
    expect(linkinginforesponseDeserialized.getRequested()).toEqual(linkinginforesponse1.getRequested());

    // Verify includeLabel true
    // Verify serialized arrays.
    linkinginforesponseDeserialized = deserialize(
        linkinginforesponse1.toArray(true));
    expect(linkinginforesponseDeserialized.toArray(true)).toEqual(linkinginforesponse1.toArray(true));

    // Verify fields.
    expect(linkinginforesponseDeserialized.getRequested()).toEqual(linkinginforesponse1.getRequested());

    // Verify includeLabel false
    // Verify serialized arrays.
    linkinginforesponseDeserialized = new LinkingInfoResponse(linkinginforesponse1.toArray(false), false);
    expect(linkinginforesponseDeserialized.toArray(false)).toEqual(linkinginforesponse1.toArray(false));

    // Verify fields.
    expect(linkinginforesponseDeserialized.getRequested()).toEqual(linkinginforesponse1.getRequested());
  });
});

describe('LoginButtonCoordinates', () => {
  it('should deserialize correctly', () => {
    const /** !LoginButtonCoordinates  */ loginbuttoncoordinates1 = new LoginButtonCoordinates();
    loginbuttoncoordinates1.setLoginButtonCoordinatesList([]);

    let loginbuttoncoordinatesDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    loginbuttoncoordinatesDeserialized = deserialize(
        loginbuttoncoordinates1.toArray(undefined));
    expect(loginbuttoncoordinatesDeserialized.toArray(undefined)).toEqual(loginbuttoncoordinates1.toArray(undefined));

    // Verify fields.
    expect(loginbuttoncoordinatesDeserialized.getLoginButtonCoordinatesList()).toEqual(loginbuttoncoordinates1.getLoginButtonCoordinatesList());

    // Verify includeLabel true
    // Verify serialized arrays.
    loginbuttoncoordinatesDeserialized = deserialize(
        loginbuttoncoordinates1.toArray(true));
    expect(loginbuttoncoordinatesDeserialized.toArray(true)).toEqual(loginbuttoncoordinates1.toArray(true));

    // Verify fields.
    expect(loginbuttoncoordinatesDeserialized.getLoginButtonCoordinatesList()).toEqual(loginbuttoncoordinates1.getLoginButtonCoordinatesList());

    // Verify includeLabel false
    // Verify serialized arrays.
    loginbuttoncoordinatesDeserialized = new LoginButtonCoordinates(loginbuttoncoordinates1.toArray(false), false);
    expect(loginbuttoncoordinatesDeserialized.toArray(false)).toEqual(loginbuttoncoordinates1.toArray(false));

    // Verify fields.
    expect(loginbuttoncoordinatesDeserialized.getLoginButtonCoordinatesList()).toEqual(loginbuttoncoordinates1.getLoginButtonCoordinatesList());
  });
});

describe('OpenDialogRequest', () => {
  it('should deserialize correctly', () => {
    const /** !OpenDialogRequest  */ opendialogrequest1 = new OpenDialogRequest();
    opendialogrequest1.setUrlPath('');

    let opendialogrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    opendialogrequestDeserialized = deserialize(
        opendialogrequest1.toArray(undefined));
    expect(opendialogrequestDeserialized.toArray(undefined)).toEqual(opendialogrequest1.toArray(undefined));

    // Verify fields.
    expect(opendialogrequestDeserialized.getUrlPath()).toEqual(opendialogrequest1.getUrlPath());

    // Verify includeLabel true
    // Verify serialized arrays.
    opendialogrequestDeserialized = deserialize(
        opendialogrequest1.toArray(true));
    expect(opendialogrequestDeserialized.toArray(true)).toEqual(opendialogrequest1.toArray(true));

    // Verify fields.
    expect(opendialogrequestDeserialized.getUrlPath()).toEqual(opendialogrequest1.getUrlPath());

    // Verify includeLabel false
    // Verify serialized arrays.
    opendialogrequestDeserialized = new OpenDialogRequest(opendialogrequest1.toArray(false), false);
    expect(opendialogrequestDeserialized.toArray(false)).toEqual(opendialogrequest1.toArray(false));

    // Verify fields.
    expect(opendialogrequestDeserialized.getUrlPath()).toEqual(opendialogrequest1.getUrlPath());
  });
});

describe('RewardedAdAlternateActionRequest', () => {
  it('should deserialize correctly', () => {
    const /** !RewardedAdAlternateActionRequest  */ rewardedadalternateactionrequest1 = new RewardedAdAlternateActionRequest();
    rewardedadalternateactionrequest1.setUnused(false);

    let rewardedadalternateactionrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    rewardedadalternateactionrequestDeserialized = deserialize(
        rewardedadalternateactionrequest1.toArray(undefined));
    expect(rewardedadalternateactionrequestDeserialized.toArray(undefined)).toEqual(rewardedadalternateactionrequest1.toArray(undefined));

    // Verify fields.
    expect(rewardedadalternateactionrequestDeserialized.getUnused()).toEqual(rewardedadalternateactionrequest1.getUnused());

    // Verify includeLabel true
    // Verify serialized arrays.
    rewardedadalternateactionrequestDeserialized = deserialize(
        rewardedadalternateactionrequest1.toArray(true));
    expect(rewardedadalternateactionrequestDeserialized.toArray(true)).toEqual(rewardedadalternateactionrequest1.toArray(true));

    // Verify fields.
    expect(rewardedadalternateactionrequestDeserialized.getUnused()).toEqual(rewardedadalternateactionrequest1.getUnused());

    // Verify includeLabel false
    // Verify serialized arrays.
    rewardedadalternateactionrequestDeserialized = new RewardedAdAlternateActionRequest(rewardedadalternateactionrequest1.toArray(false), false);
    expect(rewardedadalternateactionrequestDeserialized.toArray(false)).toEqual(rewardedadalternateactionrequest1.toArray(false));

    // Verify fields.
    expect(rewardedadalternateactionrequestDeserialized.getUnused()).toEqual(rewardedadalternateactionrequest1.getUnused());
  });
});

describe('RewardedAdLoadAdRequest', () => {
  it('should deserialize correctly', () => {
    const /** !RewardedAdLoadAdRequest  */ rewardedadloadadrequest1 = new RewardedAdLoadAdRequest();
    rewardedadloadadrequest1.setAdUnit('');

    let rewardedadloadadrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    rewardedadloadadrequestDeserialized = deserialize(
        rewardedadloadadrequest1.toArray(undefined));
    expect(rewardedadloadadrequestDeserialized.toArray(undefined)).toEqual(rewardedadloadadrequest1.toArray(undefined));

    // Verify fields.
    expect(rewardedadloadadrequestDeserialized.getAdUnit()).toEqual(rewardedadloadadrequest1.getAdUnit());

    // Verify includeLabel true
    // Verify serialized arrays.
    rewardedadloadadrequestDeserialized = deserialize(
        rewardedadloadadrequest1.toArray(true));
    expect(rewardedadloadadrequestDeserialized.toArray(true)).toEqual(rewardedadloadadrequest1.toArray(true));

    // Verify fields.
    expect(rewardedadloadadrequestDeserialized.getAdUnit()).toEqual(rewardedadloadadrequest1.getAdUnit());

    // Verify includeLabel false
    // Verify serialized arrays.
    rewardedadloadadrequestDeserialized = new RewardedAdLoadAdRequest(rewardedadloadadrequest1.toArray(false), false);
    expect(rewardedadloadadrequestDeserialized.toArray(false)).toEqual(rewardedadloadadrequest1.toArray(false));

    // Verify fields.
    expect(rewardedadloadadrequestDeserialized.getAdUnit()).toEqual(rewardedadloadadrequest1.getAdUnit());
  });
});

describe('RewardedAdLoadAdResponse', () => {
  it('should deserialize correctly', () => {
    const /** !RewardedAdLoadAdResponse  */ rewardedadloadadresponse1 = new RewardedAdLoadAdResponse();
    rewardedadloadadresponse1.setSuccess(false);

    let rewardedadloadadresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    rewardedadloadadresponseDeserialized = deserialize(
        rewardedadloadadresponse1.toArray(undefined));
    expect(rewardedadloadadresponseDeserialized.toArray(undefined)).toEqual(rewardedadloadadresponse1.toArray(undefined));

    // Verify fields.
    expect(rewardedadloadadresponseDeserialized.getSuccess()).toEqual(rewardedadloadadresponse1.getSuccess());

    // Verify includeLabel true
    // Verify serialized arrays.
    rewardedadloadadresponseDeserialized = deserialize(
        rewardedadloadadresponse1.toArray(true));
    expect(rewardedadloadadresponseDeserialized.toArray(true)).toEqual(rewardedadloadadresponse1.toArray(true));

    // Verify fields.
    expect(rewardedadloadadresponseDeserialized.getSuccess()).toEqual(rewardedadloadadresponse1.getSuccess());

    // Verify includeLabel false
    // Verify serialized arrays.
    rewardedadloadadresponseDeserialized = new RewardedAdLoadAdResponse(rewardedadloadadresponse1.toArray(false), false);
    expect(rewardedadloadadresponseDeserialized.toArray(false)).toEqual(rewardedadloadadresponse1.toArray(false));

    // Verify fields.
    expect(rewardedadloadadresponseDeserialized.getSuccess()).toEqual(rewardedadloadadresponse1.getSuccess());
  });
});

describe('RewardedAdViewAdRequest', () => {
  it('should deserialize correctly', () => {
    const /** !RewardedAdViewAdRequest  */ rewardedadviewadrequest1 = new RewardedAdViewAdRequest();
    rewardedadviewadrequest1.setAdUnit('');

    let rewardedadviewadrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    rewardedadviewadrequestDeserialized = deserialize(
        rewardedadviewadrequest1.toArray(undefined));
    expect(rewardedadviewadrequestDeserialized.toArray(undefined)).toEqual(rewardedadviewadrequest1.toArray(undefined));

    // Verify fields.
    expect(rewardedadviewadrequestDeserialized.getAdUnit()).toEqual(rewardedadviewadrequest1.getAdUnit());

    // Verify includeLabel true
    // Verify serialized arrays.
    rewardedadviewadrequestDeserialized = deserialize(
        rewardedadviewadrequest1.toArray(true));
    expect(rewardedadviewadrequestDeserialized.toArray(true)).toEqual(rewardedadviewadrequest1.toArray(true));

    // Verify fields.
    expect(rewardedadviewadrequestDeserialized.getAdUnit()).toEqual(rewardedadviewadrequest1.getAdUnit());

    // Verify includeLabel false
    // Verify serialized arrays.
    rewardedadviewadrequestDeserialized = new RewardedAdViewAdRequest(rewardedadviewadrequest1.toArray(false), false);
    expect(rewardedadviewadrequestDeserialized.toArray(false)).toEqual(rewardedadviewadrequest1.toArray(false));

    // Verify fields.
    expect(rewardedadviewadrequestDeserialized.getAdUnit()).toEqual(rewardedadviewadrequest1.getAdUnit());
  });
});

describe('SkuSelectedResponse', () => {
  it('should deserialize correctly', () => {
    const /** !SkuSelectedResponse  */ skuselectedresponse1 = new SkuSelectedResponse();
    skuselectedresponse1.setSku('');
    skuselectedresponse1.setOldSku('');
    skuselectedresponse1.setOneTime(false);
    skuselectedresponse1.setPlayOffer('');
    skuselectedresponse1.setOldPlayOffer('');
    skuselectedresponse1.setCustomMessage('');
    skuselectedresponse1.setAnonymous(false);
    skuselectedresponse1.setSharingPolicyEnabled(false);

    let skuselectedresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    skuselectedresponseDeserialized = deserialize(
        skuselectedresponse1.toArray(undefined));
    expect(skuselectedresponseDeserialized.toArray(undefined)).toEqual(skuselectedresponse1.toArray(undefined));

    // Verify fields.
    expect(skuselectedresponseDeserialized.getSku()).toEqual(skuselectedresponse1.getSku());
    expect(skuselectedresponseDeserialized.getOldSku()).toEqual(skuselectedresponse1.getOldSku());
    expect(skuselectedresponseDeserialized.getOneTime()).toEqual(skuselectedresponse1.getOneTime());
    expect(skuselectedresponseDeserialized.getPlayOffer()).toEqual(skuselectedresponse1.getPlayOffer());
    expect(skuselectedresponseDeserialized.getOldPlayOffer()).toEqual(skuselectedresponse1.getOldPlayOffer());
    expect(skuselectedresponseDeserialized.getCustomMessage()).toEqual(skuselectedresponse1.getCustomMessage());
    expect(skuselectedresponseDeserialized.getAnonymous()).toEqual(skuselectedresponse1.getAnonymous());
    expect(skuselectedresponseDeserialized.getSharingPolicyEnabled()).toEqual(skuselectedresponse1.getSharingPolicyEnabled());

    // Verify includeLabel true
    // Verify serialized arrays.
    skuselectedresponseDeserialized = deserialize(
        skuselectedresponse1.toArray(true));
    expect(skuselectedresponseDeserialized.toArray(true)).toEqual(skuselectedresponse1.toArray(true));

    // Verify fields.
    expect(skuselectedresponseDeserialized.getSku()).toEqual(skuselectedresponse1.getSku());
    expect(skuselectedresponseDeserialized.getOldSku()).toEqual(skuselectedresponse1.getOldSku());
    expect(skuselectedresponseDeserialized.getOneTime()).toEqual(skuselectedresponse1.getOneTime());
    expect(skuselectedresponseDeserialized.getPlayOffer()).toEqual(skuselectedresponse1.getPlayOffer());
    expect(skuselectedresponseDeserialized.getOldPlayOffer()).toEqual(skuselectedresponse1.getOldPlayOffer());
    expect(skuselectedresponseDeserialized.getCustomMessage()).toEqual(skuselectedresponse1.getCustomMessage());
    expect(skuselectedresponseDeserialized.getAnonymous()).toEqual(skuselectedresponse1.getAnonymous());
    expect(skuselectedresponseDeserialized.getSharingPolicyEnabled()).toEqual(skuselectedresponse1.getSharingPolicyEnabled());

    // Verify includeLabel false
    // Verify serialized arrays.
    skuselectedresponseDeserialized = new SkuSelectedResponse(skuselectedresponse1.toArray(false), false);
    expect(skuselectedresponseDeserialized.toArray(false)).toEqual(skuselectedresponse1.toArray(false));

    // Verify fields.
    expect(skuselectedresponseDeserialized.getSku()).toEqual(skuselectedresponse1.getSku());
    expect(skuselectedresponseDeserialized.getOldSku()).toEqual(skuselectedresponse1.getOldSku());
    expect(skuselectedresponseDeserialized.getOneTime()).toEqual(skuselectedresponse1.getOneTime());
    expect(skuselectedresponseDeserialized.getPlayOffer()).toEqual(skuselectedresponse1.getPlayOffer());
    expect(skuselectedresponseDeserialized.getOldPlayOffer()).toEqual(skuselectedresponse1.getOldPlayOffer());
    expect(skuselectedresponseDeserialized.getCustomMessage()).toEqual(skuselectedresponse1.getCustomMessage());
    expect(skuselectedresponseDeserialized.getAnonymous()).toEqual(skuselectedresponse1.getAnonymous());
    expect(skuselectedresponseDeserialized.getSharingPolicyEnabled()).toEqual(skuselectedresponse1.getSharingPolicyEnabled());
  });
});

describe('SmartBoxMessage', () => {
  it('should deserialize correctly', () => {
    const /** !SmartBoxMessage  */ smartboxmessage1 = new SmartBoxMessage();
    smartboxmessage1.setIsClicked(false);

    let smartboxmessageDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    smartboxmessageDeserialized = deserialize(
        smartboxmessage1.toArray(undefined));
    expect(smartboxmessageDeserialized.toArray(undefined)).toEqual(smartboxmessage1.toArray(undefined));

    // Verify fields.
    expect(smartboxmessageDeserialized.getIsClicked()).toEqual(smartboxmessage1.getIsClicked());

    // Verify includeLabel true
    // Verify serialized arrays.
    smartboxmessageDeserialized = deserialize(
        smartboxmessage1.toArray(true));
    expect(smartboxmessageDeserialized.toArray(true)).toEqual(smartboxmessage1.toArray(true));

    // Verify fields.
    expect(smartboxmessageDeserialized.getIsClicked()).toEqual(smartboxmessage1.getIsClicked());

    // Verify includeLabel false
    // Verify serialized arrays.
    smartboxmessageDeserialized = new SmartBoxMessage(smartboxmessage1.toArray(false), false);
    expect(smartboxmessageDeserialized.toArray(false)).toEqual(smartboxmessage1.toArray(false));

    // Verify fields.
    expect(smartboxmessageDeserialized.getIsClicked()).toEqual(smartboxmessage1.getIsClicked());
  });
});

describe('StartGisSignIn', () => {
  it('should deserialize correctly', () => {
    const /** !StartGisSignIn  */ startgissignin1 = new StartGisSignIn();
    startgissignin1.setUnused(false);

    let startgissigninDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    startgissigninDeserialized = deserialize(
        startgissignin1.toArray(undefined));
    expect(startgissigninDeserialized.toArray(undefined)).toEqual(startgissignin1.toArray(undefined));

    // Verify fields.
    expect(startgissigninDeserialized.getUnused()).toEqual(startgissignin1.getUnused());

    // Verify includeLabel true
    // Verify serialized arrays.
    startgissigninDeserialized = deserialize(
        startgissignin1.toArray(true));
    expect(startgissigninDeserialized.toArray(true)).toEqual(startgissignin1.toArray(true));

    // Verify fields.
    expect(startgissigninDeserialized.getUnused()).toEqual(startgissignin1.getUnused());

    // Verify includeLabel false
    // Verify serialized arrays.
    startgissigninDeserialized = new StartGisSignIn(startgissignin1.toArray(false), false);
    expect(startgissigninDeserialized.toArray(false)).toEqual(startgissignin1.toArray(false));

    // Verify fields.
    expect(startgissigninDeserialized.getUnused()).toEqual(startgissignin1.getUnused());
  });
});

describe('SubscribeResponse', () => {
  it('should deserialize correctly', () => {
    const /** !SubscribeResponse  */ subscriberesponse1 = new SubscribeResponse();
    subscriberesponse1.setSubscribe(false);

    let subscriberesponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    subscriberesponseDeserialized = deserialize(
        subscriberesponse1.toArray(undefined));
    expect(subscriberesponseDeserialized.toArray(undefined)).toEqual(subscriberesponse1.toArray(undefined));

    // Verify fields.
    expect(subscriberesponseDeserialized.getSubscribe()).toEqual(subscriberesponse1.getSubscribe());

    // Verify includeLabel true
    // Verify serialized arrays.
    subscriberesponseDeserialized = deserialize(
        subscriberesponse1.toArray(true));
    expect(subscriberesponseDeserialized.toArray(true)).toEqual(subscriberesponse1.toArray(true));

    // Verify fields.
    expect(subscriberesponseDeserialized.getSubscribe()).toEqual(subscriberesponse1.getSubscribe());

    // Verify includeLabel false
    // Verify serialized arrays.
    subscriberesponseDeserialized = new SubscribeResponse(subscriberesponse1.toArray(false), false);
    expect(subscriberesponseDeserialized.toArray(false)).toEqual(subscriberesponse1.toArray(false));

    // Verify fields.
    expect(subscriberesponseDeserialized.getSubscribe()).toEqual(subscriberesponse1.getSubscribe());
  });
});

describe('SubscriptionLinkingCompleteResponse', () => {
  it('should deserialize correctly', () => {
    const /** !SubscriptionLinkingCompleteResponse  */ subscriptionlinkingcompleteresponse1 = new SubscriptionLinkingCompleteResponse();
    subscriptionlinkingcompleteresponse1.setPublisherProvidedId('');
    subscriptionlinkingcompleteresponse1.setSuccess(false);
    subscriptionlinkingcompleteresponse1.setLinkResultsList([]);

    let subscriptionlinkingcompleteresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    subscriptionlinkingcompleteresponseDeserialized = deserialize(
        subscriptionlinkingcompleteresponse1.toArray(undefined));
    expect(subscriptionlinkingcompleteresponseDeserialized.toArray(undefined)).toEqual(subscriptionlinkingcompleteresponse1.toArray(undefined));

    // Verify fields.
    expect(subscriptionlinkingcompleteresponseDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkingcompleteresponse1.getPublisherProvidedId());
    expect(subscriptionlinkingcompleteresponseDeserialized.getSuccess()).toEqual(subscriptionlinkingcompleteresponse1.getSuccess());
    expect(subscriptionlinkingcompleteresponseDeserialized.getLinkResultsList()).toEqual(subscriptionlinkingcompleteresponse1.getLinkResultsList());

    // Verify includeLabel true
    // Verify serialized arrays.
    subscriptionlinkingcompleteresponseDeserialized = deserialize(
        subscriptionlinkingcompleteresponse1.toArray(true));
    expect(subscriptionlinkingcompleteresponseDeserialized.toArray(true)).toEqual(subscriptionlinkingcompleteresponse1.toArray(true));

    // Verify fields.
    expect(subscriptionlinkingcompleteresponseDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkingcompleteresponse1.getPublisherProvidedId());
    expect(subscriptionlinkingcompleteresponseDeserialized.getSuccess()).toEqual(subscriptionlinkingcompleteresponse1.getSuccess());
    expect(subscriptionlinkingcompleteresponseDeserialized.getLinkResultsList()).toEqual(subscriptionlinkingcompleteresponse1.getLinkResultsList());

    // Verify includeLabel false
    // Verify serialized arrays.
    subscriptionlinkingcompleteresponseDeserialized = new SubscriptionLinkingCompleteResponse(subscriptionlinkingcompleteresponse1.toArray(false), false);
    expect(subscriptionlinkingcompleteresponseDeserialized.toArray(false)).toEqual(subscriptionlinkingcompleteresponse1.toArray(false));

    // Verify fields.
    expect(subscriptionlinkingcompleteresponseDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkingcompleteresponse1.getPublisherProvidedId());
    expect(subscriptionlinkingcompleteresponseDeserialized.getSuccess()).toEqual(subscriptionlinkingcompleteresponse1.getSuccess());
    expect(subscriptionlinkingcompleteresponseDeserialized.getLinkResultsList()).toEqual(subscriptionlinkingcompleteresponse1.getLinkResultsList());
  });
});

describe('SubscriptionLinkingLinkResult', () => {
  it('should deserialize correctly', () => {
    const /** !SubscriptionLinkingLinkResult  */ subscriptionlinkinglinkresult1 = new SubscriptionLinkingLinkResult();
    subscriptionlinkinglinkresult1.setSuccess(false);
    subscriptionlinkinglinkresult1.setSwgPublicationId('');
    subscriptionlinkinglinkresult1.setPublisherProvidedId('');

    let subscriptionlinkinglinkresultDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    subscriptionlinkinglinkresultDeserialized = deserialize(
        subscriptionlinkinglinkresult1.toArray(undefined));
    expect(subscriptionlinkinglinkresultDeserialized.toArray(undefined)).toEqual(subscriptionlinkinglinkresult1.toArray(undefined));

    // Verify fields.
    expect(subscriptionlinkinglinkresultDeserialized.getSuccess()).toEqual(subscriptionlinkinglinkresult1.getSuccess());
    expect(subscriptionlinkinglinkresultDeserialized.getSwgPublicationId()).toEqual(subscriptionlinkinglinkresult1.getSwgPublicationId());
    expect(subscriptionlinkinglinkresultDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkinglinkresult1.getPublisherProvidedId());

    // Verify includeLabel true
    // Verify serialized arrays.
    subscriptionlinkinglinkresultDeserialized = deserialize(
        subscriptionlinkinglinkresult1.toArray(true));
    expect(subscriptionlinkinglinkresultDeserialized.toArray(true)).toEqual(subscriptionlinkinglinkresult1.toArray(true));

    // Verify fields.
    expect(subscriptionlinkinglinkresultDeserialized.getSuccess()).toEqual(subscriptionlinkinglinkresult1.getSuccess());
    expect(subscriptionlinkinglinkresultDeserialized.getSwgPublicationId()).toEqual(subscriptionlinkinglinkresult1.getSwgPublicationId());
    expect(subscriptionlinkinglinkresultDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkinglinkresult1.getPublisherProvidedId());

    // Verify includeLabel false
    // Verify serialized arrays.
    subscriptionlinkinglinkresultDeserialized = new SubscriptionLinkingLinkResult(subscriptionlinkinglinkresult1.toArray(false), false);
    expect(subscriptionlinkinglinkresultDeserialized.toArray(false)).toEqual(subscriptionlinkinglinkresult1.toArray(false));

    // Verify fields.
    expect(subscriptionlinkinglinkresultDeserialized.getSuccess()).toEqual(subscriptionlinkinglinkresult1.getSuccess());
    expect(subscriptionlinkinglinkresultDeserialized.getSwgPublicationId()).toEqual(subscriptionlinkinglinkresult1.getSwgPublicationId());
    expect(subscriptionlinkinglinkresultDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkinglinkresult1.getPublisherProvidedId());
  });
});

describe('SubscriptionLinkingResponse', () => {
  it('should deserialize correctly', () => {
    const /** !SubscriptionLinkingResponse  */ subscriptionlinkingresponse1 = new SubscriptionLinkingResponse();
    subscriptionlinkingresponse1.setPublisherProvidedId('');

    let subscriptionlinkingresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    subscriptionlinkingresponseDeserialized = deserialize(
        subscriptionlinkingresponse1.toArray(undefined));
    expect(subscriptionlinkingresponseDeserialized.toArray(undefined)).toEqual(subscriptionlinkingresponse1.toArray(undefined));

    // Verify fields.
    expect(subscriptionlinkingresponseDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkingresponse1.getPublisherProvidedId());

    // Verify includeLabel true
    // Verify serialized arrays.
    subscriptionlinkingresponseDeserialized = deserialize(
        subscriptionlinkingresponse1.toArray(true));
    expect(subscriptionlinkingresponseDeserialized.toArray(true)).toEqual(subscriptionlinkingresponse1.toArray(true));

    // Verify fields.
    expect(subscriptionlinkingresponseDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkingresponse1.getPublisherProvidedId());

    // Verify includeLabel false
    // Verify serialized arrays.
    subscriptionlinkingresponseDeserialized = new SubscriptionLinkingResponse(subscriptionlinkingresponse1.toArray(false), false);
    expect(subscriptionlinkingresponseDeserialized.toArray(false)).toEqual(subscriptionlinkingresponse1.toArray(false));

    // Verify fields.
    expect(subscriptionlinkingresponseDeserialized.getPublisherProvidedId()).toEqual(subscriptionlinkingresponse1.getPublisherProvidedId());
  });
});

describe('SurveyAnswer', () => {
  it('should deserialize correctly', () => {
    const /** !SurveyAnswer  */ surveyanswer1 = new SurveyAnswer();
    surveyanswer1.setAnswerId(0);
    surveyanswer1.setAnswerText('');
    surveyanswer1.setAnswerCategory('');
    surveyanswer1.setPpsValue('');

    let surveyanswerDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    surveyanswerDeserialized = deserialize(
        surveyanswer1.toArray(undefined));
    expect(surveyanswerDeserialized.toArray(undefined)).toEqual(surveyanswer1.toArray(undefined));

    // Verify fields.
    expect(surveyanswerDeserialized.getAnswerId()).toEqual(surveyanswer1.getAnswerId());
    expect(surveyanswerDeserialized.getAnswerText()).toEqual(surveyanswer1.getAnswerText());
    expect(surveyanswerDeserialized.getAnswerCategory()).toEqual(surveyanswer1.getAnswerCategory());
    expect(surveyanswerDeserialized.getPpsValue()).toEqual(surveyanswer1.getPpsValue());

    // Verify includeLabel true
    // Verify serialized arrays.
    surveyanswerDeserialized = deserialize(
        surveyanswer1.toArray(true));
    expect(surveyanswerDeserialized.toArray(true)).toEqual(surveyanswer1.toArray(true));

    // Verify fields.
    expect(surveyanswerDeserialized.getAnswerId()).toEqual(surveyanswer1.getAnswerId());
    expect(surveyanswerDeserialized.getAnswerText()).toEqual(surveyanswer1.getAnswerText());
    expect(surveyanswerDeserialized.getAnswerCategory()).toEqual(surveyanswer1.getAnswerCategory());
    expect(surveyanswerDeserialized.getPpsValue()).toEqual(surveyanswer1.getPpsValue());

    // Verify includeLabel false
    // Verify serialized arrays.
    surveyanswerDeserialized = new SurveyAnswer(surveyanswer1.toArray(false), false);
    expect(surveyanswerDeserialized.toArray(false)).toEqual(surveyanswer1.toArray(false));

    // Verify fields.
    expect(surveyanswerDeserialized.getAnswerId()).toEqual(surveyanswer1.getAnswerId());
    expect(surveyanswerDeserialized.getAnswerText()).toEqual(surveyanswer1.getAnswerText());
    expect(surveyanswerDeserialized.getAnswerCategory()).toEqual(surveyanswer1.getAnswerCategory());
    expect(surveyanswerDeserialized.getPpsValue()).toEqual(surveyanswer1.getPpsValue());
  });
});

describe('SurveyDataTransferRequest', () => {
  it('should deserialize correctly', () => {
    const /** !SurveyDataTransferRequest  */ surveydatatransferrequest1 = new SurveyDataTransferRequest();
    surveydatatransferrequest1.setSurveyQuestionsList([]);
    surveydatatransferrequest1.setStorePpsInLocalStorage(false);

    let surveydatatransferrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    surveydatatransferrequestDeserialized = deserialize(
        surveydatatransferrequest1.toArray(undefined));
    expect(surveydatatransferrequestDeserialized.toArray(undefined)).toEqual(surveydatatransferrequest1.toArray(undefined));

    // Verify fields.
    expect(surveydatatransferrequestDeserialized.getSurveyQuestionsList()).toEqual(surveydatatransferrequest1.getSurveyQuestionsList());
    expect(surveydatatransferrequestDeserialized.getStorePpsInLocalStorage()).toEqual(surveydatatransferrequest1.getStorePpsInLocalStorage());

    // Verify includeLabel true
    // Verify serialized arrays.
    surveydatatransferrequestDeserialized = deserialize(
        surveydatatransferrequest1.toArray(true));
    expect(surveydatatransferrequestDeserialized.toArray(true)).toEqual(surveydatatransferrequest1.toArray(true));

    // Verify fields.
    expect(surveydatatransferrequestDeserialized.getSurveyQuestionsList()).toEqual(surveydatatransferrequest1.getSurveyQuestionsList());
    expect(surveydatatransferrequestDeserialized.getStorePpsInLocalStorage()).toEqual(surveydatatransferrequest1.getStorePpsInLocalStorage());

    // Verify includeLabel false
    // Verify serialized arrays.
    surveydatatransferrequestDeserialized = new SurveyDataTransferRequest(surveydatatransferrequest1.toArray(false), false);
    expect(surveydatatransferrequestDeserialized.toArray(false)).toEqual(surveydatatransferrequest1.toArray(false));

    // Verify fields.
    expect(surveydatatransferrequestDeserialized.getSurveyQuestionsList()).toEqual(surveydatatransferrequest1.getSurveyQuestionsList());
    expect(surveydatatransferrequestDeserialized.getStorePpsInLocalStorage()).toEqual(surveydatatransferrequest1.getStorePpsInLocalStorage());
  });
});

describe('SurveyDataTransferResponse', () => {
  it('should deserialize correctly', () => {
    const /** !SurveyDataTransferResponse  */ surveydatatransferresponse1 = new SurveyDataTransferResponse();
    surveydatatransferresponse1.setSuccess(false);

    let surveydatatransferresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    surveydatatransferresponseDeserialized = deserialize(
        surveydatatransferresponse1.toArray(undefined));
    expect(surveydatatransferresponseDeserialized.toArray(undefined)).toEqual(surveydatatransferresponse1.toArray(undefined));

    // Verify fields.
    expect(surveydatatransferresponseDeserialized.getSuccess()).toEqual(surveydatatransferresponse1.getSuccess());

    // Verify includeLabel true
    // Verify serialized arrays.
    surveydatatransferresponseDeserialized = deserialize(
        surveydatatransferresponse1.toArray(true));
    expect(surveydatatransferresponseDeserialized.toArray(true)).toEqual(surveydatatransferresponse1.toArray(true));

    // Verify fields.
    expect(surveydatatransferresponseDeserialized.getSuccess()).toEqual(surveydatatransferresponse1.getSuccess());

    // Verify includeLabel false
    // Verify serialized arrays.
    surveydatatransferresponseDeserialized = new SurveyDataTransferResponse(surveydatatransferresponse1.toArray(false), false);
    expect(surveydatatransferresponseDeserialized.toArray(false)).toEqual(surveydatatransferresponse1.toArray(false));

    // Verify fields.
    expect(surveydatatransferresponseDeserialized.getSuccess()).toEqual(surveydatatransferresponse1.getSuccess());
  });
});

describe('SurveyQuestion', () => {
  it('should deserialize correctly', () => {
    const /** !SurveyQuestion  */ surveyquestion1 = new SurveyQuestion();
    surveyquestion1.setQuestionId(0);
    surveyquestion1.setQuestionText('');
    surveyquestion1.setQuestionCategory('');
    surveyquestion1.setSurveyAnswersList([]);

    let surveyquestionDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    surveyquestionDeserialized = deserialize(
        surveyquestion1.toArray(undefined));
    expect(surveyquestionDeserialized.toArray(undefined)).toEqual(surveyquestion1.toArray(undefined));

    // Verify fields.
    expect(surveyquestionDeserialized.getQuestionId()).toEqual(surveyquestion1.getQuestionId());
    expect(surveyquestionDeserialized.getQuestionText()).toEqual(surveyquestion1.getQuestionText());
    expect(surveyquestionDeserialized.getQuestionCategory()).toEqual(surveyquestion1.getQuestionCategory());
    expect(surveyquestionDeserialized.getSurveyAnswersList()).toEqual(surveyquestion1.getSurveyAnswersList());

    // Verify includeLabel true
    // Verify serialized arrays.
    surveyquestionDeserialized = deserialize(
        surveyquestion1.toArray(true));
    expect(surveyquestionDeserialized.toArray(true)).toEqual(surveyquestion1.toArray(true));

    // Verify fields.
    expect(surveyquestionDeserialized.getQuestionId()).toEqual(surveyquestion1.getQuestionId());
    expect(surveyquestionDeserialized.getQuestionText()).toEqual(surveyquestion1.getQuestionText());
    expect(surveyquestionDeserialized.getQuestionCategory()).toEqual(surveyquestion1.getQuestionCategory());
    expect(surveyquestionDeserialized.getSurveyAnswersList()).toEqual(surveyquestion1.getSurveyAnswersList());

    // Verify includeLabel false
    // Verify serialized arrays.
    surveyquestionDeserialized = new SurveyQuestion(surveyquestion1.toArray(false), false);
    expect(surveyquestionDeserialized.toArray(false)).toEqual(surveyquestion1.toArray(false));

    // Verify fields.
    expect(surveyquestionDeserialized.getQuestionId()).toEqual(surveyquestion1.getQuestionId());
    expect(surveyquestionDeserialized.getQuestionText()).toEqual(surveyquestion1.getQuestionText());
    expect(surveyquestionDeserialized.getQuestionCategory()).toEqual(surveyquestion1.getQuestionCategory());
    expect(surveyquestionDeserialized.getSurveyAnswersList()).toEqual(surveyquestion1.getSurveyAnswersList());
  });
});

describe('Timestamp', () => {
  it('should deserialize correctly', () => {
    const /** !Timestamp  */ timestamp1 = new Timestamp();
    timestamp1.setSeconds(0);
    timestamp1.setNanos(0);

    let timestampDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    timestampDeserialized = deserialize(
        timestamp1.toArray(undefined));
    expect(timestampDeserialized.toArray(undefined)).toEqual(timestamp1.toArray(undefined));

    // Verify fields.
    expect(timestampDeserialized.getSeconds()).toEqual(timestamp1.getSeconds());
    expect(timestampDeserialized.getNanos()).toEqual(timestamp1.getNanos());

    // Verify includeLabel true
    // Verify serialized arrays.
    timestampDeserialized = deserialize(
        timestamp1.toArray(true));
    expect(timestampDeserialized.toArray(true)).toEqual(timestamp1.toArray(true));

    // Verify fields.
    expect(timestampDeserialized.getSeconds()).toEqual(timestamp1.getSeconds());
    expect(timestampDeserialized.getNanos()).toEqual(timestamp1.getNanos());

    // Verify includeLabel false
    // Verify serialized arrays.
    timestampDeserialized = new Timestamp(timestamp1.toArray(false), false);
    expect(timestampDeserialized.toArray(false)).toEqual(timestamp1.toArray(false));

    // Verify fields.
    expect(timestampDeserialized.getSeconds()).toEqual(timestamp1.getSeconds());
    expect(timestampDeserialized.getNanos()).toEqual(timestamp1.getNanos());
  });
});

describe('ToastCloseRequest', () => {
  it('should deserialize correctly', () => {
    const /** !ToastCloseRequest  */ toastcloserequest1 = new ToastCloseRequest();
    toastcloserequest1.setClose(false);

    let toastcloserequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    toastcloserequestDeserialized = deserialize(
        toastcloserequest1.toArray(undefined));
    expect(toastcloserequestDeserialized.toArray(undefined)).toEqual(toastcloserequest1.toArray(undefined));

    // Verify fields.
    expect(toastcloserequestDeserialized.getClose()).toEqual(toastcloserequest1.getClose());

    // Verify includeLabel true
    // Verify serialized arrays.
    toastcloserequestDeserialized = deserialize(
        toastcloserequest1.toArray(true));
    expect(toastcloserequestDeserialized.toArray(true)).toEqual(toastcloserequest1.toArray(true));

    // Verify fields.
    expect(toastcloserequestDeserialized.getClose()).toEqual(toastcloserequest1.getClose());

    // Verify includeLabel false
    // Verify serialized arrays.
    toastcloserequestDeserialized = new ToastCloseRequest(toastcloserequest1.toArray(false), false);
    expect(toastcloserequestDeserialized.toArray(false)).toEqual(toastcloserequest1.toArray(false));

    // Verify fields.
    expect(toastcloserequestDeserialized.getClose()).toEqual(toastcloserequest1.getClose());
  });
});

describe('UpdateAddPreferredSourceButtonRequest', () => {
  it('should deserialize correctly', () => {
    const /** !UpdateAddPreferredSourceButtonRequest  */ updateaddpreferredsourcebuttonrequest1 = new UpdateAddPreferredSourceButtonRequest();
    updateaddpreferredsourcebuttonrequest1.setStatus(AddPreferredSourceStatus.ADD_PREFERRED_SOURCE_STATUS_UNSPECIFIED);

    let updateaddpreferredsourcebuttonrequestDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    updateaddpreferredsourcebuttonrequestDeserialized = deserialize(
        updateaddpreferredsourcebuttonrequest1.toArray(undefined));
    expect(updateaddpreferredsourcebuttonrequestDeserialized.toArray(undefined)).toEqual(updateaddpreferredsourcebuttonrequest1.toArray(undefined));

    // Verify fields.
    expect(updateaddpreferredsourcebuttonrequestDeserialized.getStatus()).toEqual(updateaddpreferredsourcebuttonrequest1.getStatus());

    // Verify includeLabel true
    // Verify serialized arrays.
    updateaddpreferredsourcebuttonrequestDeserialized = deserialize(
        updateaddpreferredsourcebuttonrequest1.toArray(true));
    expect(updateaddpreferredsourcebuttonrequestDeserialized.toArray(true)).toEqual(updateaddpreferredsourcebuttonrequest1.toArray(true));

    // Verify fields.
    expect(updateaddpreferredsourcebuttonrequestDeserialized.getStatus()).toEqual(updateaddpreferredsourcebuttonrequest1.getStatus());

    // Verify includeLabel false
    // Verify serialized arrays.
    updateaddpreferredsourcebuttonrequestDeserialized = new UpdateAddPreferredSourceButtonRequest(updateaddpreferredsourcebuttonrequest1.toArray(false), false);
    expect(updateaddpreferredsourcebuttonrequestDeserialized.toArray(false)).toEqual(updateaddpreferredsourcebuttonrequest1.toArray(false));

    // Verify fields.
    expect(updateaddpreferredsourcebuttonrequestDeserialized.getStatus()).toEqual(updateaddpreferredsourcebuttonrequest1.getStatus());
  });
});

describe('ViewSubscriptionsResponse', () => {
  it('should deserialize correctly', () => {
    const /** !ViewSubscriptionsResponse  */ viewsubscriptionsresponse1 = new ViewSubscriptionsResponse();
    viewsubscriptionsresponse1.setNative(false);

    let viewsubscriptionsresponseDeserialized;

    // Verify includeLabel undefined
    // Verify serialized arrays.
    viewsubscriptionsresponseDeserialized = deserialize(
        viewsubscriptionsresponse1.toArray(undefined));
    expect(viewsubscriptionsresponseDeserialized.toArray(undefined)).toEqual(viewsubscriptionsresponse1.toArray(undefined));

    // Verify fields.
    expect(viewsubscriptionsresponseDeserialized.getNative()).toEqual(viewsubscriptionsresponse1.getNative());

    // Verify includeLabel true
    // Verify serialized arrays.
    viewsubscriptionsresponseDeserialized = deserialize(
        viewsubscriptionsresponse1.toArray(true));
    expect(viewsubscriptionsresponseDeserialized.toArray(true)).toEqual(viewsubscriptionsresponse1.toArray(true));

    // Verify fields.
    expect(viewsubscriptionsresponseDeserialized.getNative()).toEqual(viewsubscriptionsresponse1.getNative());

    // Verify includeLabel false
    // Verify serialized arrays.
    viewsubscriptionsresponseDeserialized = new ViewSubscriptionsResponse(viewsubscriptionsresponse1.toArray(false), false);
    expect(viewsubscriptionsresponseDeserialized.toArray(false)).toEqual(viewsubscriptionsresponse1.toArray(false));

    // Verify fields.
    expect(viewsubscriptionsresponseDeserialized.getNative()).toEqual(viewsubscriptionsresponse1.getNative());
  });
});
