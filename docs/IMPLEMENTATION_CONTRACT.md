# RVCE Events V1 platform contract

The active PRD controls Phase 1 and 2 behavior. Authorized clubs publish directly. All browser operations use a same-origin Next.js handler. Next.js authenticates Google users or dedicated accounts and talks to the Kotlin service over private gRPC. PostgreSQL owns durable state and transaction boundaries. Error responses from the BFF use `{error: string}` with an HTTP status.

Frontend imports `platformFetch<T>(action, input?)` and `uploadAsset(file, purpose)` from `@/src/lib/platform-api`. Server components and route handlers import `platformCall<T>(action, input?)` from `@/src/bff/clients/platform`. Both return the successful JSON value directly and throw a status-bearing `PlatformApiError` for failures. Browser actions below all use POST `/api/platform/{action}` and JSON input. Role sessions use an HttpOnly cookie. SSR calls take the existing session by default. Public dates and times are ISO 8601 UTC. List responses are arrays unless explicitly described otherwise.

## Shared shapes

- User: `{id,email,name,role,usn?:string,department?:string,graduationYear?:number}`. Roles are `student`, `faculty`, `club`, `scanner`, `admin`. Student/faculty IDs belong to the existing authenticated OAuth subject, club ID to the club, and scanner ID to the authorized event ID. Assets are returned as relative URLs.
- Event: `{id,clubId,clubName,slug,title,description,coverImageUrl?:string,category,tags:string[],venueName,startTime,endTime,registrationDeadline,capacity,registeredCount,waitlistEnabled,isPaid,feeAmount:number,upiId?:string,upiQrImageUrl?:string,aicteEligible,aictePoints,aicteCategory?:string,attendanceRequired,scannerUsername?:string,formSchema:Field[],status:"DRAFT"|"PUBLISHED"|"CANCELLED",registrationClosed:boolean}`. Public calls omit scanner username. Free events have fee 0. Optional URL values may be null. Editor inputs are these fields minus computed fields `id,clubId,clubName,registeredCount,status,registrationClosed`, plus optional `id` when updating and optional `scannerPassword`. Publish and lifecycle are separate actions.
- Field: `{id,label,type:"shortText"|"longText"|"select"|"radio"|"checkbox"|"file",required:boolean,options?:string[],profileKey?:"name"|"usn"|"email"|"department"|"phone"}`. A checkbox with options is a string array; without options it is a boolean. File answers are protected asset URLs. Answers use a field ID as key. Registration requires an established institutional student profile even if an organizer removes its form fields.
- Ticket: `{id,eventId,eventTitle,eventSlug,startTime,endTime,venueName,status:"CONFIRMED"|"WAITLISTED"|"CANCELLED",paymentStatus:"FREE"|"PENDING_VERIFICATION"|"VERIFIED"|"REJECTED",ticketCode?:string,registeredAt,checkedInAt?:string,studentName?:string,usn?:string,email?:string,formResponses?:Record<string,unknown>,paymentScreenshotUrl?:string,utr?:string}`. List attendee responses contain these additional fields for owning club only. Paid registration may show a code while pending but cannot be checked in until verified.
- Ledger entry: `{id,eventId,eventTitle,clubName,category,points,awardedAt,verificationHash}`. Ledger snapshot: `{student:User,totalPoints:number,targetPoints:number,cleared:boolean,entries:LedgerEntry[]}`. Counselor roster item: `{student:User,totalPoints:number,targetPoints:number,cleared:boolean}`.
- Scanner attendee: `{id,studentName,usn,checkedInAt?:string}`. Scanner data contains no email, payment, or answers.
- Club: `{id,slug,name,email,isActive:boolean}`. Admin audit entry: `{id,actorId,action,targetId,ipAddress?:string,createdAt,details?:unknown}`. Venue and category rows: `{id,name}`.

## Actions

| Action | Input | Output or behavior |
| --- | --- | --- |
| event-list | {} | Event[] for published and publicly visible events |
| event-detail | {slug} | Event or 404 |
| profile-get | {} | User (current Google identity, stored profile details if available) |
| profile-save | {usn,department,graduationYear} | User |
| ticket-register | {eventId,answers:Record, paymentScreenshotUrl?,utr?} | Ticket, idempotent by student and event |
| ticket-list | {} | Ticket[] for current student |
| ticket-cancel | {id} | Ticket |
| club-login | {username,password} | User for dedicated session, role club |
| club-recovery | {email} | {ok:true}, same response for absent account; queue time-limited recovery mail |
| club-reset | {token,password} | {ok:true}, consume single-use token |
| club-events | {} | Event[] owned by club |
| club-event | {id} | Event owned by club |
| club-save | editor input and optional `agenda` | Event; create draft or update owned event |
| club-publish | {id} | Event |
| club-close | {id} | Event |
| club-cancel | {id,reason} | Event |
| club-attendees | {eventId} | Ticket[] owned by club |
| club-payment | {id,decision:"VERIFIED" or "REJECTED"} | Ticket |
| club-report | {eventId} | {event:Event,attendees: array of {studentName,usn,checkedInAt,points}} for UI CSV export |
| club-public-list | {} | Public club profiles for active clubs with slug, name, shortDescription, and websiteUrl |
| club-public-detail | {slug} | Public club profile and published event card data including the upcoming flag |
| club-profile-get | {} | Active organizer's public club profile |
| club-profile-save | {shortDescription,websiteUrl?} | Updated public club profile |
| feedback-status | {eventId} | {eventId,eventTitle,canSubmit,submitted,rating,comment,submittedAt,unavailableReason} for the signed-in student |
| feedback-submit | {eventId,rating,comment?} | {id,eventId,rating,comment}; accepted once per confirmed attendee after the event ends |
| club-feedback | {eventId} | {eventId,responseCount,averageRating,responses:{rating,comment,submittedAt}[]} for the owning club |
| scanner-login | {eventSlug,username,password} | User for dedicated session, role scanner, id = event ID |
| scanner-status | {query?,presence?:"all" or "present" or "absent"} | {eventTitle,checkedIn,total,attendees:ScannerAttendee[]} |
| scanner-check-in | {ticketCode? or registrationId?} | {status:"CHECKED_IN" or "ALREADY_CHECKED_IN",studentName,usn,checkedInAt,checkedInBy,points} |
| ledger-me | {} | Ledger snapshot |
| transcript-create | {} | {hash,issuedAt,ledger:Ledger snapshot} |
| transcript-verify | {hash} | {hash,issuedAt,studentName,maskedUsn,totalPoints,targetPoints}; omit private ledger/contact details on public route |
| counselor-students | {} | Counselor roster item[] assigned to faculty account only |
| counselor-ledger | {studentId} | Ledger snapshot for an assigned proctee |
| counselor-clear | {studentId,cleared:boolean} | Ledger snapshot for an assigned proctee |
| admin-login | {username,password} | User for dedicated session, role admin |
| admin-clubs | {} | Club[] |
| admin-club-save | {id?,slug,name,email,password?,isActive?} | Club (provision, reset, suspend, reactivate) |
| admin-venues | {} | {id,name}[] |
| admin-venue-save | {id?,name} | {id,name} |
| admin-categories | {} | {id,name}[] |
| admin-category-save | {id?,name} | {id,name} |
| catalog-options | {} | {venues: array of {id,name}, categories: array of {id,name}} |
| admin-audit | {} | Audit entry[] most recent first |
| admin-compliance | {from,through} | {from,through,campus,departments,categories}; each aggregate row contains label, events, students, checkIns, awards, and points |
| admin-assign | {studentEmail,facultyEmail,targetPoints?:75 or 100} | {ok:true}; provision or assign an institutional counselor and optionally set the verified student requirement |
| asset-access | {assetUrl} | {allowed:boolean}; public when published as an event poster/UPI QR, or owning club/member can read its own supporting registration attachments |

Backend derives actors solely from the trusted BFF, never from input JSON. Anonymous is `PlatformActor("", "", "", "anonymous", ipAddress)`; attributes are `id,email,name,role,ipAddress` plus optional `picture`. The Kotlin dispatcher is `in.rvce.events.service.PlatformOperations.execute(action, actor, input)`. Domain handlers declare an action set and report client errors with `PlatformFailure(status, message)`. Auth endpoints need password brute-force controls and must not return credential material.

Notification API inside the backend is `in.rvce.events.notification.NotificationOutbox.enqueue(recipient: String, subject: String, message: String, ticket: TicketEmail? = null)`. `TicketEmail` has named properties `eventTitle, eventSlug, startTime, endTime, venueName, ticketCode` (strings). Recovery link path is `/club/reset?token=...` and `APP_PUBLIC_URL` resolves the absolute URL. Use this outbox within the transaction for tickets, updates, cancellations, and points. Use development-only seed/demo credentials; Production starts with env-supplied admin bootstrap if configured.

## Media and session helpers

`uploadAsset(file, purpose)` posts FormData to `/api/assets` and returns a string URL. Purposes `cover`, `upi`, `payment`, `attachment`. The API checks role, file size, verified content type, BFF-owned path, and upload ownership. Use the returned URL in the platform action. A URL from this API can be used in an image element or download link. All asset GET requests enforce ownership/reference visibility and do not expose physical filenames.

On successful `club-login`, `scanner-login`, or `admin-login`, the platform route installs the dedicated role session. Clear the session with `POST /api/auth/logout`. Google sign-in can use `/api/auth/login?returnTo=/...` with a local path. Development sign-in supports `/api/auth/mock?profile=student|faculty&returnTo=/...`. Session authority must remain server-side.

Public events include `clubSlug` when their club is active, and `agenda` entries with `id`, `title`, `startTime`, `endTime`, `venueName`, and `description`. A club can publish up to 100 sessions per event. Sessions must fit within the event start and end, and parallel sessions may overlap. Omitting the agenda preserves the existing schedule on edit. Sending an empty array clears it.

Feedback reminders queue once per eligible registration within 14 days after a published event ends. The scheduler skips registrations with a submitted rating. The reminder uses the notification outbox, and the organizer's view returns ratings and notes without attendee identifiers.

Institutional reports use inclusive India Standard Time dates and count attendance by check-in time. Department totals use each student's saved department. AICTE category totals include only credited check-ins. Event and student counts are distinct within each group. The CSV contains the same aggregates as the dashboard.
