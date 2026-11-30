# Chopper Duel

An arcade helicopter duel with computer and invite-link multiplayer modes. Open this folder in Codex to work on the project.

## Run locally

With Node.js 24 or later, run these commands from this folder.

    npm install
    npm run dev

Open the local address printed by Vite. Select **Play against computer** to fly Pink on the left or **Start multiplayer game** to invite a friend. Use the arrow keys to fly and Spacebar to fire, or swipe to fly and tap to fire on a touchscreen. The computer starts slow and gets faster, reacts sooner, and aims more precisely with each point you score, reaching full difficulty at eight. Keys accelerate the helicopter. Release to drift. The last horizontal input sets the firing direction.

Hit your opponent or survive their crash to score. The island, side walls, and floor cause crashes. Helicopters can slide safely along the ceiling. A simultaneous knockout is a draw. First to ten wins. Select Back to menu to leave the match.

## Develop

Run `npm test` for headless simulation tests and `npm run build` for type checking and a static production build in apps/web/dist.

The 60 Hz model lives in packages/game-core/duel.ts. Tuning values are provisional. During the first playtest, try releasing and reversing both axes near the island and compare braking distance with your memory of the DOS game.

The startup screen shows the package version and the build’s PR number. The build uses `GAME_PR_NUMBER` when set, then Amplify’s `AWS_PULL_REQUEST_ID` for PR previews, then the latest merged PR in the checkout’s first-parent Git history. The label disappears when play begins.

## Invite-link multiplayer

Pink hosts the authoritative 60 Hz model; Green sends controls over an ordered,
reliable WebRTC data channel. Both players can use the arrow keys and Spacebar or
swipe/tap. Only the host calculates hits and scores. Online matches pause until
both tabs have focus and are visible; returning from a messenger resumes play.
Back to menu leaves online play. Host Retry makes a **new** invite; share it
again. Guests can retry their invite, but a claimed or departed room needs a new
host invite. There are no accounts or reconnect seat recovery in v1.

The fragment contains a cryptographically random 192-bit bearer invite. Opening
the page in a browser joins automatically; ordinary HTTP link previews receive
neither the fragment nor a seat. A preview that actually executes the complete
application with the fragment behaves like a browser. Invites expire after one
hour, enforced by the Lambda even before DynamoDB TTL cleanup. Leaving either
peer invalidates the room. The host can wait for a friend without a setup timeout;
after pairing, connection setup has a 30-second deadline with Retry and exit.

Signalling carries SDP/ICE only. Gameplay never passes through AWS. The default
STUN setting is Google's public `stun:stun.l.google.com:19302`; override it with
`VITE_STUN_URL` (a STUN URL, not TURN). Direct WebRTC cannot traverse every mobile
carrier, symmetric NAT or firewall. Failed connections require retrying, changing
networks, or local play. No TURN, Kinesis, EC2 or gameplay relay is supplied.

### Owner deployment and web builds

Requires Node 24+, AWS SAM CLI and AWS credentials. The same template creates one
WebSocket API, one Lambda and one on-demand table per stack. IAM table and
ManageConnections permissions refer only to that stack's resources. These commands
are manual owner actions, run from the repository root:

```sh
npm ci
npm ci --prefix infra/signalling
sam validate --lint --template-file infra/template.yaml --region eu-west-2
sam build --template-file infra/template.yaml
sam deploy --config-file "$PWD/infra/samconfig.toml" --config-env choppers-dev
# After owner validation, deploy the independent production stack:
sam deploy --config-file "$PWD/infra/samconfig.toml" --config-env choppers-prod
```

Both configurations use eu-west-2 and explicit stack names `choppers-dev` and
`choppers-prod`. Deploy the built template produced by `sam build` (SAM selects
`.aws-sam/build/template.yaml` by default). Retrieve each stack's `WebSocketUrl`
output with the AWS console or:

```sh
aws cloudformation describe-stacks --stack-name choppers-dev --region eu-west-2 \
  --query 'Stacks[0].Outputs[?OutputKey==`WebSocketUrl`].OutputValue' --output text
```

Use separate build-time files `apps/web/.env.development.local` and
`apps/web/.env.production.local` containing the corresponding stack URL:

```dotenv
VITE_SIGNAL_URL=wss://YOUR_API.execute-api.eu-west-2.amazonaws.com/live
VITE_STUN_URL=stun:stun.l.google.com:19302
```

`npm run dev` reads development configuration; `npm run build` reads production.
For a dev-stack static build use `npm run build -- --mode development`. Serve
`apps/web/dist` over HTTPS. These values are public browser configuration, not
credentials. With no `VITE_SIGNAL_URL`, online start is disabled and local play
works. Do not publish production builds pointing at the dev stack.

### Verification and phone checklist

`npm test` covers physics, touch controls, input latching, atomic concurrent seat
claims, expiry, sender isolation, preview connections and departure. The root `npm ci` installs the signalling workspace dependencies too. `npm run build`
type-checks and builds. `npm run test:webrtc` uses two isolated Chromium browser
contexts, real RTC data channels and the production Lambda handler behind a local
WebSocket/in-memory DynamoDB adapter. It checks pause/resume, guest movement and
fire, matching scores, full invites, departure, setup timeout and exit. Set
`CHROMIUM_PATH` if Chromium is not at `/usr/bin/chromium`. Browser automation
supplies focus explicitly so two headless contexts model separate devices.

Local results for this change: 23 tests pass; production build passes; SAM basic/lint
validation and SAM build pass. Real browser exercise was attempted but **blocked**
by the execution environment's managed Chromium `WebRtcIPHandling` policy
`disable_non_proxied_udp`: no ICE candidates were produced, so the connected-client
assertion timed out. This is not a successful end-to-end WebRTC result. AWS was
not deployed; DynamoDB/API Gateway integration, public STUN connectivity and
physical devices have not been verified here.

Before merging, run the browser test on a machine permitting direct WebRTC and
perform this short owner test against the deployed dev stack:

1. On a phone on Wi-Fi, start multiplayer. Switch to WhatsApp, send the copied
   invite, and verify the host remains paused while away. Opening messenger link
   previews must not claim the seat.
2. Open the invite on another phone using mobile data. Return to the host tab;
   verify both can swipe, tap to fire, release controls and see the same score.
   Switch away from each phone and return; check there are no stuck controls.
3. Open the same invite in a third browser: it must show full. Close a peer and
   verify departure; retry with a new host invite. Test an expired room too.
4. Block direct UDP or use an incompatible network: verify setup failure after
   30 seconds, Retry, and Back to menu. Repeat with production configuration
   only after the owner deploys and approves it.
