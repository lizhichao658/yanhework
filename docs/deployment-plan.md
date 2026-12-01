# Deployment status（历史运维记录）

> 历史文档：记录 2026-10/11 的云端测试与暂停操作，测试数、路径与状态均已过期；当前状态以 `docs/roadmap.md`、`docs/testing.md` 为准。

## Testing paused at the user's request

The user asked to stop this round of testing here. Cleanup is verified: the owned yanheQueuedJobs timer is disabled (Enable=0), Gateway AI and scheduler flags are 0, Worker AI is 0, and no queued/processing jobs were found. Functions remain Active; source, cases, reports and budget records were not deleted or reinitialized. Do not resume testing, enable the timer/AI, or proceed with the experience build until the user asks to continue.

A CLI update notice appended after the Worker JSON caused a parse failure during cleanup; one update omitted the original variables. The complete pre-operation snapshot was immediately used to restore all six Worker variables with AI off. Final management reads confirm every non-pause variable matches the original snapshot, including model credentials and test members. Gateway non-pause variables also match. No model was invoked during cleanup. User-facing record: <历史证据路径> Private before/after responses are under work/cloud-test-stop.

## 2026-11-04 automatic review reset requested and clean audio accepted

The new phone audio Word report contains the actual self-introduction transcript with no preceding museum-image text; AI returned partial coverage with five pending human checks and zero recorded risk clues. The original was preserved unchanged. Independent audio transport/result/export acceptance now has evidence alongside earlier image/video and Word-sharing confirmations.

At the user's explicit request, media-type changes now automatically clear the current review instead of asking to keep text. Successful same-type replacement and removal clear the previous text/results too. Cancelled selection and saved cases are retained. One reset routine clears derived findings, tasks, drafts, coverage/history and export feedback; old async completions cannot repopulate the new review, including when opening a saved case. All 329 tests across 19 files passed (54 page tests), JS syntax and three-page WXML/WXSS compilation passed. Active source copies match and project/cloud config plus the migration baseline are unchanged. The operator should recompile/preview and confirm this UI behavior on the phone; no repeated paid model test is required for reset behavior. Evidence note: <历史证据路径>

## 2026-11-04 image result accepted and cross-media text carryover fixed

The user supplied phone-exported image and audio Word reports. Both contain completed AI analysis. The image report has seven pending human checks and generated platform drafts. The audio report retains the preceding museum-image text and analyzes it alongside personal-introduction audio; an independent clean audio acceptance is therefore still pending.

The page now asks whether to start a new review and clear text or explicitly reuse text when replacing a prior media item with nonempty text. Initial manual text attachment, cancellation, and saved cases are preserved; stale choices cannot overwrite a reopened case. All 323 tests across 19 files passed (48 page tests), JS syntax passed, and the active extracted project's page is synchronized with unchanged project/cloud config and migration baseline. No cloud redeploy or paid call was made. The operator should recompile/preview, start a new review with empty attached text, and submit the 10-second audio once. Report: <历史证据路径>

## 2026-11-04 phone Word opening and sharing confirmed by user

The user completed the phone instructions and supplied a Word report received through WeChat. Structural and full-text inspection confirms returned AI analysis for a video, partial coverage, six pending human checks, and zero recorded risk clues; the source was preserved without modification. The user's phone Word export/open/share confirmation is recorded. Phone image and audio test outcomes are still awaiting clarification; final human review and release readiness are not claimed. If the source is the prepared lunar-eclipse fixture, the new report's moonrise description requires correction against the original. Evidence note: <历史证据路径>

## 2026-11-04 user-confirmed video result and Word export

After the picker fix, the user confirmed success and supplied the mini-program-generated Word report. Read-only structural and full-text inspection confirms a returned AI video analysis matching the 17.79-second lunar test clip, zero recorded risk clues, five pending human checks, and partial coverage. No product or platform marketing copy was invented for the noncommercial clip. This establishes the DevTools video flow and DOCX content export; it does not establish final human confirmation, rendered layout quality, or phone file sharing. Next is phone preview/scan acceptance for media selection, result display, and Word opening/sharing. Evidence note: <历史证据路径>

## 2026-11-04 DevTools video selection fix verified

DevTools now uses chooseMessageFile with type video; phones retain chooseMedia and have a chat-video alternative. Video metadata waits are bounded to two seconds and skipped in DevTools, with cloud ffprobe retaining final validation. Empty/malformed selections report recoverable errors, temporary paths receive usable display names, and stale selector/metadata callbacks cannot replace a newly opened case.

Full local verification passed 317 tests across 19 files, including 42 page integration tests; JS syntax and all three WXML/WXSS page compilations passed. The three changed page files were copied to the active 2026-10-27 extracted project, with matching hashes and unchanged project/cloud configuration and migration baseline. Actual native UI verification selected the prepared 18-second MP4, displayed its preview and approximately 0.12 MB size, and showed an available Submit AI button. The video remains selected for the operator. No paid video call or cloud redeployment was performed in this fix; cloud video and phone media/Word acceptance remain outstanding. Report: <历史证据路径>

The records below describe earlier cloud states, not a new live cloud query on November 4.

## 2026-10-30 first real cloud text acceptance passed

The user confirmed the mini program displays AI completion and its audit result. The backend job was observed changing from queued to completed/estimated. Safe projected metadata confirms doubao-seed-2-1-lite-260915 / audit-v2, 1271 prompt and 283 completion tokens, and an estimated charge of 0.001781 yuan. Budget changed from 0.122878 to 0.124659 yuan accounted and from 29.877122 to 29.875341 yuan remaining, exactly matching the task estimate. Creation to completion was 56.109 seconds, including scheduling/preparation and model/result persistence.

The first real text submission, background processing, model return, budget accounting, and client result display are now accepted. Cloud image/audio/video acceptance and phone Word sharing are still outstanding. Four existing, attributed 2026-10-25 media fixtures were copied with matching SHA256 into outputs/言合-云端多模态验收素材 for the next manual tests; their earlier local-model results are not claimed as current cloud results. User report: <历史证据路径>

The checkpoints below retain earlier configuration and pending-test states.

## 2026-10-30 cloud enablement verification

After the operator's enablement report, live reads found Gateway/Worker AI enabled but the Gateway scheduler marker off, no Worker triggers, and Admin bootstrap still enabled. Corrected only those remaining settings: created and re-read one enabled `yanheQueuedJobs` timer on `$LATEST` (`0 * * * * * *`), enabled Gateway `YANHE_SCHEDULER_READY`, and disabled Admin `YANHE_ENABLE_ADMIN_BOOTSTRAP`. Every other Gateway/Admin environment variable was preserved. Worker health is configured/binaryReady true; Worker/Admin private client rules still hold. An administrative Timer event with the empty queue returned `ok:true,idle:true`.

Budget remains 30 / 0.122878 / 29.877122 yuan. No model was called during this configuration work. The jobs collection was empty at the read checkpoint. The client health/identity path and a real scheduled paid audit remain to be accepted by submitting one short text from the authorized mini program; a user test-result question is pending. Guide: <历史证据路径>

The checkpoints below retain the earlier deployment stages; their AI-off / no-timer descriptions are historical.

## 2026-10-30 verified cloud checkpoint

Worker code is deployed and the live `$LATEST` health check returns `ok:true`, `binaryReady:true`, `binaryError:null`, and limits 60 / 45000 / 35000. A real EACCES failure was fixed by preparing the packaged ffprobe in a private Linux temporary directory (directory 0700, binary 0500); both health and media inspection use that path. Full local suite: 19 files / 299 tests passed; seven related JavaScript syntax checks passed.

The final Worker management read confirms Nodejs20.19 / 60 seconds / 512 MB / Active. All six original environment variables are exactly unchanged, the payg key is retained, and nonempty Gateway/Worker member lists match. Gateway and Admin remain Nodejs20.19 with 20 seconds / 256 MB and 15 seconds / 256 MB respectively. Admin bootstrap is off. The original migration baseline is byte-identical, and all 18 affected source copies in the active extracted project match the repository.

Function security was merged and re-read successfully: the original wildcard is preserved, Gateway requires nonanonymous login, and Worker/Admin explicitly deny client invocation. The final Admin status read confirms budget 30 yuan / accounted 0.122878 / remaining 29.877122. No model was called.

AI remains disabled, the Gateway scheduler marker remains off, and there are no live timers. A local Worker config.json has been prepared for the operator's Upload Trigger action. Next: upload/confirm the minute timer, enable the Gateway scheduler marker and Gateway/Worker AI flags, then submit a real short text from the authorized WeChat client and finish media/device acceptance. User guide: <历史证据路径>

The 2026-10-29 checkpoint below records the earlier login interruption and is superseded by this verified checkpoint.

## 2026-10-29 current deployment checkpoint

The 60-second Worker adaptation is implemented. The full local suite passed 292 tests across 18 files, and the seven changed JavaScript modules passed syntax checks. A code-only update of yanheWorker returned `Code updated`; post-update cloud health and environment comparisons are pending renewed CloudBase CLI login. Do not treat the upload response as runtime acceptance.

The latest pre-update management reads confirmed Nodejs20.19 for all three functions: Gateway 20 seconds / 256 MB, Worker 60 seconds / 512 MB, and Admin 15 seconds / 256 MB. The paid Ark key exists only on Worker; Gateway and Worker test-member lists match. All AI switches are off, Admin bootstrap is closed, and no timer is enabled. The initialized budget is 30 yuan, with 0.122878 yuan conservatively accounted and 29.877122 yuan remaining; do not initialize it again.

Worker uses a 45-second soft processing window, at most 35 seconds for the model, 10 seconds for signed media reads and 5 seconds for media inspection. SDK timeout is 5 seconds per request, not a deadline for a whole transaction. If the platform terminates execution, the existing 180-second job lease and conservative accounting recover the task for human verification without automatic paid retries. Local HTTP model timeout remains 100 seconds.

Next gates: verify Worker health (`binaryReady:true`, `workerLimits` 60 / 45000 / 35000), confirm environment variables and the budget are unchanged, merge explicit private client-invocation rules for Worker/Admin, then configure the minute timer and enable the two audit switches for a controlled short-text cloud test. Keep AI disabled until those deployment checks are complete. The active extracted project is the 2026-10-27 bundle, whose original migration baseline must be preserved; do not rebuild or reinitialize an already initialized budget.

The following paragraphs are historical 2026-10-28 backup-stage notes. Their original runtime, timeout and migration descriptions are superseded by this checkpoint.

Last reviewed: 2026-10-28. Local and real-model smoke tests have passed. The operator has uploaded the three cloud functions; live inventory and a verified backup now exist, but cloud audit acceptance has not been performed.

2026-10-28 configuration update: the registered AppID is now wx69e2020322eeb528. Management API reads confirm all three functions currently use Nodejs16.13, 256 MB, index.main and a 3-second timeout. Worker has three custom environment variables (environment ID, AI switch and AppID); Gateway/Admin have none, and ARK_API_KEY is absent. All three trigger lists are empty. The existing function security policy is CUSTOM with a wildcard rule and no explicit Worker/Admin private rules. These are the actual backed-up settings, not proof of deployment readiness. Runtime is fixed at creation; the intended Worker configuration is Nodejs20.19 / 180 seconds / 512 MB.

A read-only backup contains 17541 deployed code/dependency files plus real configuration, environment variables, triggers and function permissions. The 52781129-byte ZIP passed every entry's SHA256, size and CRC checks. Backup SHA256: 631db1e21228098977c9989af28121617a3fa2376b31876e459a5c61b89f6e72. No functions, rules, triggers or database/budget records were changed and no model was called during backup. User-facing scope and restore notes: <历史证据路径> Cloud runtime migration, private permissions, budget migration, scheduler configuration and cloud/device acceptance remain outstanding.

The user supplied CloudBase environment `cloud1-d2gbs3fy2a2f716a3` (name cloud1), and has no server or registered domain. The environment's live permissions and database type have not been independently queried. A function-based adapter and source bundle builder now exist in cloudbase/ and server/cloud-*.cjs. Local HTTP remains the default and is unchanged. Do not purchase resources or enable metered billing on the user's behalf without authorization.

## Implemented cloud adapter

- Event functions yanheGateway, yanheWorker, yanheAdmin; no CloudRun container or self-managed domain is required for this path.
- Private storage tickets, bounded SDK-signed file reads, ffprobe, persistent database tasks, idempotent request IDs and a transaction-backed budget with no automatic unknown-charge retry.
- Worker and Admin deny client invocation in function-security.json. Only Gateway is client-facing, with trusted WeChat identity plus an explicit test-member list. A provider timer executes queued work; YANHE_SCHEDULER_READY and YANHE_AI_ENABLED default off.
- Admin-only, one-time migration of historical budget including uncertain reservations; it refuses to overwrite existing accounting.
- Cloud runtime and dependencies have not been exercised in the target environment. The bundle is ready for operator upload/configuration and cloud/device acceptance, not proof of a deployed service. See cloudbase/README.md for the complete procedure.

## Current service constraints

- Node.js 20+ and ffprobe are runtime dependencies. Required app sources are `server/{index,config,ark,budget,media}.cjs`, `miniprogram/utils/{engine-instance,rule-engine,dictionary}.js`, and both `prompts/audit-v1.md` and `prompts/audit-v2.md`.
- Production host must listen on 0.0.0.0 and the configured platform port. Current config reads YANHE_PORT, not PORT.
- API health currently requires the independent access token. An unauthenticated HTTP probe returns 401.
- Requests contain inline Base64, up to 20 MiB raw media, while model work may take 100 seconds. This is not a drop-in fit for the WeChat callContainer path.
- BudgetLedger loads a local JSONL journal into a process-local Map. Neither an ephemeral cloud filesystem nor a shared file across replicas supplies durable, atomic global budgeting.

## Cloud adaptation acceptance requirements

1. Upload media privately to cloud storage; validate environment, caller, object ownership, byte size and real media content before a paid call. Avoid arbitrary URL downloads.
2. Create a short-lived submission API and durable task states. Use a platform-supported worker that remains active for the whole request/job. Do not start an unawaited background task after returning a container HTTP response.
3. Reserve budget transactionally before model invocation. Preserve the existing accounted amount and uncertain reservations. Restart, retry, duplicate submission and multiple instances must not reset or overspend the global limit; never automatically retry an uncertain paid invocation.
4. Store model credentials only server-side. Correlate callers, uploads and task result ownership. Restrict public ingress and redact headers, environment values and media bytes from logs.
5. Supply a Linux container with ffprobe, a writable temporary directory, bounded runtime resources, correct port and a health probe consistent with authentication.
6. Verify real-device upload, job polling/failure, manual fallback, budget continuity and Word sharing before publishing an experience build.

The remaining deployment gates are live SDK/binary compatibility, correct resource permissions, budget migration, reviewed timer quotas, real cloud calls and real-device acceptance. Do not copy `.env.local`, runtime journals, tests, media samples, project-private configs or the full repository into an external build context. The builder uses an explicit source allowlist and packages only a conservative aggregate migration baseline.

User-facing account setup guide: `<历史证据路径>

Sources: https://docs.cloudbase.net/quick-start/create-env ; https://docs.cloudbase.net/run/limitation ; https://developers.weixin.qq.com/miniprogram/dev/wxcloudservice/wxcloudrun/src/development/call/mini.html ; https://docs.cloudbase.net/run/develop/developing-guide .




