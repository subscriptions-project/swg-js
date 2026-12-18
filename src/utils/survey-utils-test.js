/**
 * Copyright 2025 The Subscribe with Google Authors. All Rights Reserved.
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

import {ActivityIframeView} from '../ui/activity-iframe-view';
import {
  AnalyticsEvent,
  CtaMode,
  EventOriginator,
  SurveyAnswer,
  SurveyDataTransferRequest,
  SurveyDataTransferResponse,
  SurveyQuestion,
} from '../proto/api_messages';
import {ClientEventManager} from '../runtime/client-event-manager';
import {Constants} from './constants';
import {MockDeps} from '../../test/mock-deps';
import {PageConfig} from '../model/page-config';
import {Storage} from '../runtime/storage';
import {
  createCtaModeEventParams,
  handleSurveyDataTransferRequest,
} from './survey-utils';
import {tick} from '../../test/tick';

const productId = 'pub1:label1';
const TEST_SURVEYONRESULTCONFIGID = 'survey onsResult config id';
const TEST_QUESTION_CATEGORY_1 = 'Test Question Category 1';
const TEST_QUESTION_TEXT_1 = 'Test Question 1';
const TEST_QUESTION_CATEGORY_2 = 'Test Question Category 2';
const TEST_QUESTION_TEXT_2 = 'Test Question 2';
const TEST_ANSWER_CATEGORY_1 = 'Test Answer Category 1';
const TEST_ANSWER_TEXT_1 = 'Test Answer 1';
const TEST_ANSWER_PPS_1 = '1';
const TEST_ANSWER_CATEGORY_2 = 'Test Answer Category 2';
const TEST_ANSWER_TEXT_2 = 'Test Answer 2';
const TEST_ANSWER_PPS_2 = '2';
const TEST_SURVEYQUESTION_1 = new SurveyQuestion();
const TEST_SURVEYANSWER_1 = new SurveyAnswer();

TEST_SURVEYANSWER_1.setAnswerCategory(TEST_ANSWER_CATEGORY_1);
TEST_SURVEYANSWER_1.setAnswerText(TEST_ANSWER_TEXT_1);
TEST_SURVEYANSWER_1.setPpsValue(TEST_ANSWER_PPS_1);

const TEST_SURVEYANSWER_2 = new SurveyAnswer();
TEST_SURVEYANSWER_2.setAnswerCategory(TEST_ANSWER_CATEGORY_2);
TEST_SURVEYANSWER_2.setAnswerText(TEST_ANSWER_TEXT_2);
TEST_SURVEYANSWER_2.setPpsValue(TEST_ANSWER_PPS_2);

TEST_SURVEYQUESTION_1.setQuestionCategory(TEST_QUESTION_CATEGORY_1);
TEST_SURVEYQUESTION_1.setQuestionText(TEST_QUESTION_TEXT_1);
TEST_SURVEYQUESTION_1.setSurveyAnswersList([
  TEST_SURVEYANSWER_1,
  TEST_SURVEYANSWER_2,
]);

const TEST_SURVEYQUESTION_2 = new SurveyQuestion();
TEST_SURVEYQUESTION_2.setQuestionCategory(TEST_QUESTION_CATEGORY_2);
TEST_SURVEYQUESTION_2.setQuestionText(TEST_QUESTION_TEXT_2);
TEST_SURVEYQUESTION_2.setSurveyAnswersList([TEST_SURVEYANSWER_2]);

const TEST_SURVEYDATATRANSFERREQUEST = new SurveyDataTransferRequest();
TEST_SURVEYDATATRANSFERREQUEST.setSurveyQuestionsList([
  TEST_SURVEYQUESTION_1,
  TEST_SURVEYQUESTION_2,
]);
const TEST_SURVEYONRESULTRESPONSE = {
  configurationId: TEST_SURVEYONRESULTCONFIGID,
  data: {
    he: null,
    ae: [
      {
        le: null,
        ue: 'Test Question 1',
        ce: 'Test Question Category 1',
        ge: [
          {
            ie: null,
            ne: 'Test Answer 1',
            re: 'Test Answer Category 1',
            oe: '1',
          },
          {
            ie: null,
            ne: 'Test Answer 2',
            re: 'Test Answer Category 2',
            oe: '2',
          },
        ],
      },
      {
        le: null,
        ue: 'Test Question 2',
        ce: 'Test Question Category 2',
        ge: [
          {
            ie: null,
            ne: 'Test Answer 2',
            re: 'Test Answer Category 2',
            oe: '2',
          },
        ],
      },
    ],
    answers: [
      {
        questionText: 'Test Question 1',
        questionCategory: 'Test Question Category 1',
        surveyAnswers: [
          {
            answerText: 'Test Answer 1',
            answerCategory: 'Test Answer Category 1',
          },
          {
            answerText: 'Test Answer 2',
            answerCategory: 'Test Answer Category 2',
          },
        ],
      },
      {
        questionText: 'Test Question 2',
        questionCategory: 'Test Question Category 2',
        surveyAnswers: [
          {
            answerText: 'Test Answer 2',
            answerCategory: 'Test Answer Category 2',
          },
        ],
      },
    ],
  },
};
const TEST_SURVEYANSWER_EMPTY = new SurveyAnswer();
const TEST_SURVEYQUESTION_EMPTY = new SurveyQuestion();
TEST_SURVEYQUESTION_EMPTY.setSurveyAnswersList([TEST_SURVEYANSWER_EMPTY]);
const TEST_EMPTY_SURVEYDATATRANSFERREQUEST = new SurveyDataTransferRequest();
TEST_EMPTY_SURVEYDATATRANSFERREQUEST.setSurveyQuestionsList([
  TEST_SURVEYQUESTION_EMPTY,
]);
const TEST_SURVEYDATATRANSFERREQUEST_WITHPPS = new SurveyDataTransferRequest();
TEST_SURVEYDATATRANSFERREQUEST_WITHPPS.setSurveyQuestionsList([
  TEST_SURVEYQUESTION_1,
  TEST_SURVEYQUESTION_2,
]);
TEST_SURVEYDATATRANSFERREQUEST_WITHPPS.setStorePpsInLocalStorage(true);
const TEST_SURVEYDATATRANSFERREQUEST_WITHPPS_NOVALUES =
  new SurveyDataTransferRequest();
TEST_SURVEYDATATRANSFERREQUEST_WITHPPS_NOVALUES.setStorePpsInLocalStorage(true);

describes.realWin('Survey utils', (env) => {
  let deps;
  let win;
  let logEventSpy;
  let storageGetSpy;
  let storageSetSpy;
  let activityIframeView;
  let activityIframeViewExecuteSpy;
  beforeEach(() => {
    deps = new MockDeps();
    win = Object.assign(
      {},
      {
        location: {href: 'https://www.test.com'},
        document: env.win.document,
        gtag: () => {},
      },
      {}
    );
    vi.spyOn(deps, 'win').mockReturnValue(win);
    const eventManager = new ClientEventManager(Promise.resolve());
    logEventSpy = vi
      .spyOn(eventManager, 'logEvent')
      .mockImplementation(() => {});
    vi.spyOn(deps, 'eventManager').mockReturnValue(eventManager);
    const pageConfig = new PageConfig(productId);
    const storage = new Storage(win, pageConfig);
    storageGetSpy = vi.spyOn(storage, 'get').mockResolvedValue(null);
    storageSetSpy = vi.spyOn(storage, 'set').mockResolvedValue();
    vi.spyOn(deps, 'storage').mockReturnValue(storage);
    vi.spyOn(self.console, 'warn').mockImplementation(() => {});

    activityIframeView = new ActivityIframeView(
      win,
      deps.activityPorts,
      '',
      {}
    );
    activityIframeViewExecuteSpy = vi
      .spyOn(activityIframeView, 'execute')
      .mockImplementation(() => {});
  });

  describe('handleSurveyDataTransferRequest', () => {
    it(`with successful Google Analytics logging`, async () => {
      const successSurveyDataTransferResponse =
        new SurveyDataTransferResponse();
      successSurveyDataTransferResponse.setSuccess(true);

      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_POPUP
      );
      await tick(10);

      expect(logEventSpy).toHaveBeenCalledTimes(4);
      expect(logEventSpy).toHaveBeenNthCalledWith(
        1,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_POPUP},
        },
        {
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_1,
            'event_label': TEST_ANSWER_TEXT_1,
            'survey_question': TEST_QUESTION_TEXT_1,
            'survey_question_category': TEST_QUESTION_CATEGORY_1,
            'survey_answer': TEST_ANSWER_TEXT_1,
            'survey_answer_category': TEST_ANSWER_CATEGORY_1,
            'content_id': TEST_QUESTION_CATEGORY_1,
            'content_group': TEST_QUESTION_TEXT_1,
            'content_type': TEST_ANSWER_TEXT_1,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        2,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_POPUP},
        },
        {
          // Rendering response for more than first survey answer choice
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_1,
            'event_label': TEST_ANSWER_TEXT_2,
            'survey_question': TEST_QUESTION_TEXT_1,
            'survey_question_category': TEST_QUESTION_CATEGORY_1,
            'survey_answer': TEST_ANSWER_TEXT_2,
            'survey_answer_category': TEST_ANSWER_CATEGORY_2,
            'content_id': TEST_QUESTION_CATEGORY_1,
            'content_group': TEST_QUESTION_TEXT_1,
            'content_type': TEST_ANSWER_TEXT_2,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        3,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_POPUP},
        },
        {
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_2,
            'event_label': TEST_ANSWER_TEXT_2,
            'survey_question': TEST_QUESTION_TEXT_2,
            'survey_question_category': TEST_QUESTION_CATEGORY_2,
            'survey_answer': TEST_ANSWER_TEXT_2,
            'survey_answer_category': TEST_ANSWER_CATEGORY_2,
            'content_id': TEST_QUESTION_CATEGORY_2,
            'content_group': TEST_QUESTION_TEXT_2,
            'content_type': TEST_ANSWER_TEXT_2,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        4,
        {
          eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_COMPLETE,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          // Called through logSwgEvent(), therefore need to create new EventParams
          additionalParameters: createCtaModeEventParams(
            CtaMode.CTA_MODE_POPUP
          ),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        successSurveyDataTransferResponse
      );
    });

    it(`with successful Google Analytics logging for inline`, async () => {
      const successSurveyDataTransferResponse =
        new SurveyDataTransferResponse();
      successSurveyDataTransferResponse.setSuccess(true);

      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_INLINE
      );
      await tick(10);

      expect(logEventSpy).toHaveBeenCalledTimes(4);
      expect(logEventSpy).toHaveBeenNthCalledWith(
        1,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_INLINE},
        },
        {
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_1,
            'event_label': TEST_ANSWER_TEXT_1,
            'survey_question': TEST_QUESTION_TEXT_1,
            'survey_question_category': TEST_QUESTION_CATEGORY_1,
            'survey_answer': TEST_ANSWER_TEXT_1,
            'survey_answer_category': TEST_ANSWER_CATEGORY_1,
            'content_id': TEST_QUESTION_CATEGORY_1,
            'content_group': TEST_QUESTION_TEXT_1,
            'content_type': TEST_ANSWER_TEXT_1,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        2,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_INLINE},
        },
        {
          // Rendering response for more than first survey answer choice
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_1,
            'event_label': TEST_ANSWER_TEXT_2,
            'survey_question': TEST_QUESTION_TEXT_1,
            'survey_question_category': TEST_QUESTION_CATEGORY_1,
            'survey_answer': TEST_ANSWER_TEXT_2,
            'survey_answer_category': TEST_ANSWER_CATEGORY_2,
            'content_id': TEST_QUESTION_CATEGORY_1,
            'content_group': TEST_QUESTION_TEXT_1,
            'content_type': TEST_ANSWER_TEXT_2,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        3,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_INLINE},
        },
        {
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_2,
            'event_label': TEST_ANSWER_TEXT_2,
            'survey_question': TEST_QUESTION_TEXT_2,
            'survey_question_category': TEST_QUESTION_CATEGORY_2,
            'survey_answer': TEST_ANSWER_TEXT_2,
            'survey_answer_category': TEST_ANSWER_CATEGORY_2,
            'content_id': TEST_QUESTION_CATEGORY_2,
            'content_group': TEST_QUESTION_TEXT_2,
            'content_type': TEST_ANSWER_TEXT_2,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        4,
        {
          eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_COMPLETE,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          // Called through logSwgEvent(), therefore need to create new EventParams
          additionalParameters: createCtaModeEventParams(
            CtaMode.CTA_MODE_INLINE
          ),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        successSurveyDataTransferResponse
      );
    });

    it(`with failed Google Analytics logging`, async () => {
      const winWithNoGtag = Object.assign({}, win);
      delete winWithNoGtag.gtag;
      vi.spyOn(deps, 'win').mockReturnValue(winWithNoGtag);
      const successSurveyDataTransferResponse =
        new SurveyDataTransferResponse();
      successSurveyDataTransferResponse.setSuccess(false);

      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_POPUP
      );
      await tick(10);

      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        successSurveyDataTransferResponse
      );
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_FAILED,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          // Called through logSwgEvent(), therefore need to create new EventParams
          additionalParameters: createCtaModeEventParams(
            CtaMode.CTA_MODE_POPUP
          ),
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it(`with failed logging for inline CTA`, async () => {
      const winWithNoGtag = Object.assign({}, win);
      delete winWithNoGtag.gtag;
      vi.spyOn(deps, 'win').mockReturnValue(winWithNoGtag);
      const successSurveyDataTransferResponse =
        new SurveyDataTransferResponse();
      successSurveyDataTransferResponse.setSuccess(false);

      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_INLINE
      );
      await tick(10);

      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        successSurveyDataTransferResponse
      );
      expect(logEventSpy).toHaveBeenCalledTimes(1);
      expect(logEventSpy).toHaveBeenCalledWith(
        {
          eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_FAILED,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: false,
          // Called through logSwgEvent(), therefore need to create new EventParams
          additionalParameters: createCtaModeEventParams(
            CtaMode.CTA_MODE_INLINE
          ),
          configurationId: null,
        },
        undefined,
        undefined
      );
    });

    it(`with successful gtm logging`, async () => {
      const winWithDataLayer = Object.assign({}, win);
      delete winWithDataLayer.gtag;
      winWithDataLayer.dataLayer = {
        push: () => {},
      };
      vi.spyOn(deps, 'win').mockReturnValue(winWithDataLayer);

      const successSurveyDataTransferResponse =
        new SurveyDataTransferResponse();
      successSurveyDataTransferResponse.setSuccess(true);

      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_POPUP
      );
      await tick(10);

      expect(logEventSpy).toHaveBeenCalledTimes(4);
      expect(logEventSpy).toHaveBeenNthCalledWith(
        1,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_POPUP},
        },
        {
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_1,
            'event_label': TEST_ANSWER_TEXT_1,
            'survey_question': TEST_QUESTION_TEXT_1,
            'survey_question_category': TEST_QUESTION_CATEGORY_1,
            'survey_answer': TEST_ANSWER_TEXT_1,
            'survey_answer_category': TEST_ANSWER_CATEGORY_1,
            'content_id': TEST_QUESTION_CATEGORY_1,
            'content_group': TEST_QUESTION_TEXT_1,
            'content_type': TEST_ANSWER_TEXT_1,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        2,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_POPUP},
        },
        {
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_1,
            'event_label': TEST_ANSWER_TEXT_2,
            'survey_question': TEST_QUESTION_TEXT_1,
            'survey_question_category': TEST_QUESTION_CATEGORY_1,
            'survey_answer': TEST_ANSWER_TEXT_2,
            'survey_answer_category': TEST_ANSWER_CATEGORY_2,
            'content_id': TEST_QUESTION_CATEGORY_1,
            'content_group': TEST_QUESTION_TEXT_1,
            'content_type': TEST_ANSWER_TEXT_2,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        3,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_POPUP},
        },
        {
          googleAnalyticsParameters: {
            'event_category': TEST_QUESTION_CATEGORY_2,
            'event_label': TEST_ANSWER_TEXT_2,
            'survey_question': TEST_QUESTION_TEXT_2,
            'survey_question_category': TEST_QUESTION_CATEGORY_2,
            'survey_answer': TEST_ANSWER_TEXT_2,
            'survey_answer_category': TEST_ANSWER_CATEGORY_2,
            'content_id': TEST_QUESTION_CATEGORY_2,
            'content_group': TEST_QUESTION_TEXT_2,
            'content_type': TEST_ANSWER_TEXT_2,
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        4,
        {
          eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_COMPLETE,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          // Called through logSwgEvent(), therefore need to create new EventParams
          additionalParameters: createCtaModeEventParams(
            CtaMode.CTA_MODE_POPUP
          ),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        successSurveyDataTransferResponse
      );
    });

    describe('onResult', () => {
      beforeEach(() => {
        const winWithNoGtag = Object.assign({}, win);
        delete winWithNoGtag.gtag;
        vi.spyOn(deps, 'win').mockReturnValue(winWithNoGtag);
      });

      describe('successful', () => {
        function expectSuccessfulTransfer() {
          const successSurveyDataTransferResponse =
            new SurveyDataTransferResponse();
          successSurveyDataTransferResponse.setSuccess(true);
          expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
          expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
            successSurveyDataTransferResponse
          );
          expect(logEventSpy).toHaveBeenCalledTimes(1);
          expect(logEventSpy).toHaveBeenCalledWith(
            {
              eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_COMPLETE,
              eventOriginator: EventOriginator.SWG_CLIENT,
              isFromUserAction: true,
              // Called through logSwgEvent(), therefore need to create new EventParams
              additionalParameters: createCtaModeEventParams(
                CtaMode.CTA_MODE_UNSPECIFIED
              ),
              configurationId: null,
            },
            undefined,
            undefined
          );
        }

        it(`with result`, async () => {
          const onResult = vi.fn().mockResolvedValue(true);

          handleSurveyDataTransferRequest(
            TEST_SURVEYDATATRANSFERREQUEST,
            deps,
            activityIframeView,
            TEST_SURVEYONRESULTCONFIGID,
            CtaMode.CTA_MODE_UNSPECIFIED,
            onResult
          );
          await tick(10);

          expect(onResult).toHaveBeenCalledTimes(1);
          expect(onResult).toHaveBeenCalledWith(TEST_SURVEYONRESULTRESPONSE);
          expectSuccessfulTransfer();
        });

        it(`with empty questions`, async () => {
          const onResult = vi.fn().mockResolvedValue(true);

          const request = new SurveyDataTransferRequest();
          request.setSurveyQuestionsList(null);

          handleSurveyDataTransferRequest(
            request,
            deps,
            activityIframeView,
            TEST_SURVEYONRESULTCONFIGID,
            CtaMode.CTA_MODE_UNSPECIFIED,
            onResult
          );
          await tick(10);

          expect(onResult).toHaveBeenCalledTimes(1);
          expect(onResult).toHaveBeenCalledWith({
            configurationId: TEST_SURVEYONRESULTCONFIGID,
            data: {
              he: null,
              ae: [],
              answers: [],
            },
          });
          expectSuccessfulTransfer();
        });

        it(`with empty answers`, async () => {
          const onResult = vi.fn().mockResolvedValue(true);

          const question = new SurveyQuestion();
          question.setQuestionId(1);
          question.setQuestionText('Question Text');
          question.setQuestionCategory('Question Category');
          question.setSurveyAnswersList(null);

          const request = new SurveyDataTransferRequest();
          request.setSurveyQuestionsList([question]);

          handleSurveyDataTransferRequest(
            request,
            deps,
            activityIframeView,
            TEST_SURVEYONRESULTCONFIGID,
            CtaMode.CTA_MODE_UNSPECIFIED,
            onResult
          );
          await tick(10);

          expect(onResult).toHaveBeenCalledTimes(1);
          expect(onResult).toHaveBeenCalledWith({
            configurationId: TEST_SURVEYONRESULTCONFIGID,
            data: {
              he: null,
              ae: [
                {
                  le: 1,
                  ue: 'Question Text',
                  ce: 'Question Category',
                  ge: [],
                },
              ],
              answers: [
                {
                  questionText: 'Question Text',
                  questionCategory: 'Question Category',
                  surveyAnswers: [],
                },
              ],
            },
          });
          expectSuccessfulTransfer();
        });
      });

      it(`with failed logging`, async () => {
        const onResult = vi.fn().mockResolvedValue(false);
        const failSurveyDataTransferResponse = new SurveyDataTransferResponse();
        failSurveyDataTransferResponse.setSuccess(false);

        handleSurveyDataTransferRequest(
          TEST_SURVEYDATATRANSFERREQUEST,
          deps,
          activityIframeView,
          TEST_SURVEYONRESULTCONFIGID,
          CtaMode.CTA_MODE_UNSPECIFIED,
          onResult
        );
        await tick(10);

        expect(onResult).toHaveBeenCalledTimes(1);
        expect(onResult).toHaveBeenCalledWith(TEST_SURVEYONRESULTRESPONSE);
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_FAILED,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            // Called through logSwgEvent(), therefore need to create new EventParams
            additionalParameters: createCtaModeEventParams(
              CtaMode.CTA_MODE_UNSPECIFIED
            ),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
        expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
          failSurveyDataTransferResponse
        );
      });

      it(`with logging exception`, async () => {
        const onResult = vi.fn(() => {
          throw new Error('Test Callback Exception');
        });
        const failSurveyDataTransferResponse = new SurveyDataTransferResponse();
        failSurveyDataTransferResponse.setSuccess(false);

        handleSurveyDataTransferRequest(
          TEST_SURVEYDATATRANSFERREQUEST,
          deps,
          activityIframeView,
          TEST_SURVEYONRESULTCONFIGID,
          CtaMode.CTA_MODE_POPUP,
          onResult
        );
        await tick(10);

        expect(onResult).toHaveBeenCalledTimes(1);
        expect(onResult).toHaveBeenCalledWith(TEST_SURVEYONRESULTRESPONSE);
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_FAILED,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            // Called through logSwgEvent(), therefore need to create new EventParams
            additionalParameters: createCtaModeEventParams(
              CtaMode.CTA_MODE_POPUP
            ),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
        expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
          failSurveyDataTransferResponse
        );
        expect(self.console.warn).toHaveBeenCalledWith(
          '[swg.js] Exception in publisher provided logging callback: Error: Test Callback Exception'
        );
      });

      it(`with logging rejection`, async () => {
        const onResult = vi
          .fn()
          .mockRejectedValue(new Error('Test Callback Exception'));
        const failSurveyDataTransferResponse = new SurveyDataTransferResponse();
        failSurveyDataTransferResponse.setSuccess(false);

        handleSurveyDataTransferRequest(
          TEST_SURVEYDATATRANSFERREQUEST,
          deps,
          activityIframeView,
          TEST_SURVEYONRESULTCONFIGID,
          CtaMode.CTA_MODE_POPUP,
          onResult
        );
        await tick(10);

        expect(onResult).toHaveBeenCalledTimes(1);
        expect(onResult).toHaveBeenCalledWith(TEST_SURVEYONRESULTRESPONSE);
        expect(logEventSpy).toHaveBeenCalledTimes(1);
        expect(logEventSpy).toHaveBeenCalledWith(
          {
            eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_FAILED,
            eventOriginator: EventOriginator.SWG_CLIENT,
            isFromUserAction: false,
            // Called through logSwgEvent(), therefore need to create new EventParams
            additionalParameters: createCtaModeEventParams(
              CtaMode.CTA_MODE_POPUP
            ),
            configurationId: null,
          },
          undefined,
          undefined
        );
        expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
        expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
          failSurveyDataTransferResponse
        );
        expect(self.console.warn).toHaveBeenCalledWith(
          '[swg.js] Exception in publisher provided logging callback: Error: Test Callback Exception'
        );
      });
    });

    it(`empty SurveyDataTransferRequest without onResult logging`, async () => {
      const successSurveyDataTransferResponse =
        new SurveyDataTransferResponse();
      successSurveyDataTransferResponse.setSuccess(true);

      handleSurveyDataTransferRequest(
        TEST_EMPTY_SURVEYDATATRANSFERREQUEST,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_POPUP
      );
      await tick(10);

      expect(logEventSpy).toHaveBeenCalledTimes(2);
      expect(logEventSpy).toHaveBeenNthCalledWith(
        1,
        {
          eventType: AnalyticsEvent.ACTION_SURVEY_DATA_TRANSFER,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          additionalParameters: {ctaMode: CtaMode.CTA_MODE_POPUP},
        },
        {
          googleAnalyticsParameters: {
            'event_category': '',
            'event_label': '',
            'survey_question': '',
            'survey_question_category': '',
            'survey_answer': '',
            'survey_answer_category': '',
            'content_id': '',
            'content_group': '',
            'content_type': '',
          },
        }
      );
      expect(logEventSpy).toHaveBeenNthCalledWith(
        2,
        {
          eventType: AnalyticsEvent.EVENT_SURVEY_DATA_TRANSFER_COMPLETE,
          eventOriginator: EventOriginator.SWG_CLIENT,
          isFromUserAction: true,
          // Called through logSwgEvent(), therefore need to create new EventParams
          additionalParameters: createCtaModeEventParams(
            CtaMode.CTA_MODE_POPUP
          ),
          configurationId: null,
        },
        undefined,
        undefined
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledWith(
        successSurveyDataTransferResponse
      );
    });

    it(`with successful PPS storage in empty localStorage`, async () => {
      const newIabTaxonomyMap = {
        [Constants.PPS_AUDIENCE_TAXONOMY_KEY]: {values: ['1', '2']},
      };

      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST_WITHPPS,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_POPUP
      );
      await tick(10);

      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        'ppstaxonomies',
        JSON.stringify(newIabTaxonomyMap),
        true
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
    });

    it(`with successful PPS storage in populated localStorage`, async () => {
      const existingIabTaxonomyMap = {
        [Constants.PPS_AUDIENCE_TAXONOMY_KEY]: {values: ['2', '3', '4']},
      };
      const newIabTaxonomyMap = {
        [Constants.PPS_AUDIENCE_TAXONOMY_KEY]: {
          values: ['1', '2', '3', '4'],
        },
      };
      storageGetSpy.mockResolvedValue(JSON.stringify(existingIabTaxonomyMap));

      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST_WITHPPS,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_POPUP
      );
      await tick(10);

      expect(storageGetSpy).toHaveBeenCalledTimes(1);
      expect(storageGetSpy).toHaveBeenCalledWith('ppstaxonomies', true);
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        'ppstaxonomies',
        JSON.stringify(newIabTaxonomyMap),
        true
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
    });

    it(`with successful PPS storage with no PPS ppstaxonomies but flag enabled`, async () => {
      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST_WITHPPS_NOVALUES,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_POPUP
      );

      await tick(10);

      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        'ppstaxonomies',
        JSON.stringify({[Constants.PPS_AUDIENCE_TAXONOMY_KEY]: {values: []}}),
        true
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
    });

    it(`with improper existing PPS`, async () => {
      const existingIabTaxonomyMapBadFormat = {
        'test': {'values': ['5']},
      };
      const newIabTaxonomyMap = {
        [Constants.PPS_AUDIENCE_TAXONOMY_KEY]: {values: ['1', '2']},
      };
      storageGetSpy.mockResolvedValue(
        JSON.stringify(existingIabTaxonomyMapBadFormat)
      );

      handleSurveyDataTransferRequest(
        TEST_SURVEYDATATRANSFERREQUEST_WITHPPS,
        deps,
        activityIframeView,
        'configId',
        CtaMode.CTA_MODE_POPUP
      );
      await tick(10);

      expect(storageGetSpy).toHaveBeenCalledTimes(1);
      expect(storageGetSpy).toHaveBeenCalledWith('ppstaxonomies', true);
      expect(storageSetSpy).toHaveBeenCalledTimes(1);
      expect(storageSetSpy).toHaveBeenCalledWith(
        'ppstaxonomies',
        JSON.stringify(newIabTaxonomyMap),
        true
      );
      expect(activityIframeViewExecuteSpy).toHaveBeenCalledTimes(1);
    });
  });
});
