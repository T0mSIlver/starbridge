# Harnesses

## How an answer comes back

An agent posts a question, keeps working and ends its turn; the answer arrives as a new prompt.
Where nothing can deliver a prompt, the agent runs `starbridge wait <id> --timeout 5m` before
ending its turn. `ask` prints which of the two applies (#203). `wait <id>` marks the decision
waiting, which notifies the owner once more; `wait --no-mark` collects the answer to a question
that blocks nothing yet, such as one for tomorrow, without that (#603). A `wait` without an id, run in an
agent's session, takes only that session's answers (#324). `ask` promises a prompt in Claude Code
only when that session's mod called the local agent within the last 45 s (#537), or when the mod
named the subagent that asks (#1702); after `/clear` the mod's
hello under the new id names the old one (`replaces`), which then no longer counts. An installed plugin is no proof,
since a session started before it, or one whose mod failed to load, has none; without an agent,
the poller's lease says only that some session runs a mod. When unsure, `ask` prints the `wait`
line, the safe side: at worst a prompt repeats an answer the agent already read.

`ask` picks the answer's one route when it is asked, from what the agent sees then (`routeFor`,
`cli/src/decisions/route.ts`), and records it with the question (#2284). The routes are `mod`
(Claude Code's mod, or Cursor's hooks, take it from the agent's session events), `extension` (the
Pi extension or the opencode plugin, the same way), `codex` (the agent steers or queues it into
the Codex session), `agy` (the agent sends it to the Antigravity conversation's language server)
and `t3` (the agent sends it with `t3 thread send`), and `turn` (the mod, Pi extension or opencode plugin of a
`claude -p`, `pi -p` or `opencode run` run hands it into the turn that runs, below). `ask` promises a prompt exactly when there is a route other than
`turn`, and the agent pushes an answer into Codex, Antigravity or T3 Code only by that route. The
promise and the delivery had been worked out apart and disagreed (#321, #863, #2100, #2101). An
ask with no session, a held one and `ask --wait`, which prints the answer itself, get no route:
nothing pushes their answer (#2289). The session's own mod or extension still takes any answer
to its session, the `wait` line's safe side.

| Harness | Delivery |
|---|---|
| Claude Code: terminal, desktop app's Code tab, IDEs | The mod (`mod/`) long-polls the local agent's socket in 25 s cycles and submits each answer with `$.prompt.submit`; during a turn, it goes with the next tool result instead (#1484, #1584) |
| Claude Code in an app that runs it through the Agent SDK and keeps the session open (such as T3 Code) | The mod: from the start when the app names itself in `CLAUDE_CODE_ENTRYPOINT`, as T3 Code does; else from the session's second turn, and in the first, `wait` (#2100) |
| `claude -p` | While the run works, the next tool result, as in a running turn; after it, `wait`: the run ends with its last turn, so nothing would run a prompt (#321, #2258) |
| Agent SDK scripts | `wait` in the first turn; then the mod, as for an app that keeps the session open (#2100) |
| Codex TUI | The local agent runs `codex queue --thread <id>`; the message only says to run `starbridge wait <id>`, since other local users can read process arguments (#274). Retried each minute, 30 times. During a turn, the answer goes in with the daemon's `turn/steer` instead, answer and all (#1486, #1584). A daemon down at the ask means `wait`, and nothing is queued later (#2182, #2284) |
| `codex exec` | `wait`: nothing runs a queued message once exec returns, and exec runs the thread in its own process, which no control socket reaches mid-turn. The thread's rollout tells exec apart (#245, #2258) |
| Codex in an app that runs its own `codex app-server` | `wait`: the daemon would load the thread and run the answer's turn where that app never shows it. The rollout's `originator`, `codex-tui` for the TUI, tells them apart (#2101). In T3 Code, the row below |
| A session T3 Code runs: Claude Code, Codex on T3's app-server, opencode or Pi with Starbridge's extension | The local agent runs `t3 thread send <thread> -`, the answer on stdin, so the thread shows it as a message and runs it: next if busy, at once if idle, after resuming a stopped thread. For Claude Code only once the mod has not called for 45 s; for the others in place of the extension or `wait` (#2244) |
| Pi TUI and RPC | The Pi extension (`mod/pi`) calls `pi.sendUserMessage(text, { deliverAs: "steer" })`: a busy session takes it after its current tool calls (#232, #1584) |
| opencode TUI and `serve` | The opencode plugin (`mod/opencode`) calls `client.session.promptAsync`, one loop per session (#300); a busy session takes it at its next step (#1484) |
| Claude Code subagents | The mod sends the answer to the subagent that asked with `$.session.send` (#1702) |
| `pi -p` | While the run works, a steer, as in a running turn; after it, `wait` (#2280: below) |
| `opencode run` | While the run works, `promptAsync`, taken at the next step; after it, `wait` (#2280: below) |
| Other harnesses' subagents | `wait` (#2258: below) |
| Antigravity, interactive | The local agent sends the answer to the conversation's language server, at the address and token `ask` saw, with `SendUserCascadeMessage` run when idle. Retried each minute, 30 times (#961) |
| `agy -p` | `wait`: its language server ends with the run |
| `cursor-agent` | Setup's `stop` hook holds up to 10 minutes while the conversation has a question open and returns the answer as `followup_message`, Cursor's next user message (#956) |
| `cursor-agent -p` | `wait`: it runs no stop hook |
| Cursor IDE | `wait`: its commands get no conversation id |

- **The mod** (#7, #35, #48, #68). Why a mod and not Claude Code channels: channels need launch
  flags and an allowlist. A mod cannot listen on a port and its `$.http.fetch` aborts after 30 s,
  hence the short cycles. The CLI hands an answer again until the mod acks it, and the mod
  re-reads the session id before submitting, so an answer that arrives during `/clear` waits for
  the session that asked; `/resume` keeps polling under the resumed id. Without a local agent the mod
  falls back to polling through the CLI, and both paths share the set of submitted lines.
- **An answer survives the session's process** (#1517). The mod confirms a line as soon as it
  submits it, so `wait` and `waiting` never print an answer already queued as a prompt. But
  Claude Code loses a queued prompt when its process exits, so the mod also writes each line to
  `mod-sent/<session>.json` in the CLI's config folder before submitting it, and removes it once
  its turn starts. A process that finds lines another process left there submits them again,
  once, which `--resume` does. Each line carries the submitting process's token from `$.state`,
  so a hot reload, which keeps the queued prompt, submits nothing twice; nor does a process
  while another live one runs that session, as Claude Code's `sessions/<pid>.json` shows.
- **Answers during a turn** (#1484, #1584). Every answer enters a running turn at its next tool
  call, wherever the harness allows: an agent that did not mark a card waiting has guessed it
  can work on without the answer, and when the answer changes the work, the turn builds on the
  guess (#1575: 31 minutes on a concept the answer rejected). Claude Code itself puts a message
  typed during a turn in at the next tool call. In the skill eval (`evals/skill/results/1584`),
  Haiku 5.5 acted on all 6 answers that came mid-turn and finished the job in its first turn,
  where the same answer queued for the turn's end left every file on the old pick until a
  second one. Claude Code's mod puts the answer in the main agent's next tool result as
  context, since it runs a submitted prompt only after the turn; an answer that comes after the
  turn's last tool call goes as a prompt once it ends. It goes out one way only: the mod's own
  `prompt.submit` hook never sees its own prompts, so it could not drop a second copy. A
  subagent's tool results carry none: the answer is for the agent that asked, which gets it as
  below. Pi steers with
  `deliverAs: "steer"`; opencode takes it at its next step. Codex steers with its daemon's
  `turn/steer` over the control socket, which sits in a folder only the owner opens, so the
  steer carries the answer rather than a pointer to it, and queues when no turn runs (#1486).
  Antigravity and Cursor only queue, so their answers come after the turn. The waiting state
  still tells the owner the agent is blocked, and `starbridge waiting <id>` prints an answer
  already in. The skill forbids waiting in a background task or with a monitor, which costs a
  process per card and can deliver an answer twice.
- **A Claude Code subagent's question** (#1702). A subagent's Bash runs under its parent's
  session id and no id of its own, and the subagent-guard mod refuses `starbridge wait` there, so
  before #1702 its answer went to the parent, or nowhere when it made up a `--session`. The mod's
  `tool.call` hook sees the subagent's `agentId`: on a command that runs `starbridge ask` it
  exports `STARBRIDGE_CLAUDE_AGENT` first, and the CLI keeps the id with the decision when the
  question is the session's own. The permission check judges the command as the subagent wrote
  it, so the export never asks anyone. An environment variable, because `ask`'s output, the
  other way to learn the id, is hidden by a command such as `id=$(starbridge ask …)`. The mod
  sends the answer with `$.session.send({ to: { agentId } })`, one message per subagent for the
  lines one poll brings, whether or not the main agent's turn runs: a running subagent reads it
  at its next tool call, and a finished one is resumed with it (`mod/e2e`, cases `subrunning`
  and `subfinished`). When the send fails, the subagent gone, the answer goes to the parent as
  a prompt that names the subagent, and keeps going there, so a retry never reaches both. Claude
  Code holds a running subagent's message in memory until its next tool round, so the mod keeps
  each answer it sent to a running subagent in `mod-sent` until a tool round of the subagent
  ends after the send, and sends nothing it could not record; a process that exits first leaves
  it to the parent, as for a queued prompt. A subagent that finishes without another tool round
  never reads it, so its end hands the parent what came after its last round, and drops the
  rest (#1729). A finished subagent needs no record: the message is
  the prompt it resumes with, which its transcript keeps. Claude Code runs no mod hook on the
  tool calls of a subagent a mod resumed, so a question that subagent asks again goes to the
  parent, as before #1702. In an agent's session, `ask --session` takes only an id the
  environment carries, its own or a parent's (#1748): any other went into a session that never
  asked, or nowhere for a made-up one, so `ask` asks as its own session instead and says so.
- **Answers that come in together** (#1597). The answers one session has waiting when it is
  handed them go as one message, one `Answer to …` line each, in the order they came, so five
  answers queued behind a turn start one turn rather than five, each on part of the picture.
  Claude Code's mod, Pi's extension and opencode's plugin take every line one poll brings as one
  prompt; mid-turn the next tool result already carries them all. An answer that comes after
  that poll goes on its own, or with the tool result after it: holding answers back to gather
  more would delay the first. The mod records each line and drops it when the prompt's turn
  starts, all at once. For Codex the agent steers them as one message, or queues one notice
  naming every decision; Antigravity gets them in one message; Cursor's stop hook and
  Antigravity's `Stop` hook already returned every answer in one follow-up.
- **Which sessions run the mod's loop** (#863). Claude Code tells a mod whether a person is at
  the prompt, and says no both for `claude -p` and for sessions a host such as Claude desktop's
  Code tab or an IDE runs through the SDK. The mod tells them apart by `CLAUDE_CODE_ENTRYPOINT`:
  it starts its loop in an interactive session, or one whose entry point is set and is not
  `sdk-cli` (`claude -p`), `sdk-ts` or `sdk-py` (Agent SDK scripts). An app may also run Claude
  Code through the SDK for a person, and keep the session open between turns: nothing at the
  start tells it from a script, but the SDK closes a script's input after its first result, so
  only a session a host keeps open has a second turn. So an `sdk-ts` or `sdk-py` session starts
  its loop when its first turn ends (#2100). `ask` promises a prompt whenever the session's mod
  was seen, even with `CLAUDE_CODE_SESSION_ATTENDED=0`, which SDK sessions carry as `claude -p`
  does: a question asked once the loop runs comes from a turn the host kept the session for. One
  asked in the first turn still gets the `wait` line. A script that streams several prompts and
  then stops may still miss an answer promised in its later turns.
  `starbridge status` run from a session whose mod never called says so.
- **Headless runs** (#2258, card d_evil-sight-long). `claude -p`, `codex exec`, `pi -p` and
  `opencode run` end with their turn, so an answer that comes later reaches the session only by
  starting a new run with it (`claude -p --resume`, `codex exec resume`), which would spend quota
  unwatched, with permission flags Starbridge can only guess: none starts one, and `ask` keeps
  printing the `wait` line. While a `claude -p` run works, its mod hands an answer in with the
  next tool result, as in any running turn: it polls only the local agent, with 1 s holds since
  the run exits only once the mod's open call returns, and submits no prompt, so a line that
  misses the turn stays unconfirmed for `wait`. Its hello says `headless`, each poll so an
  agent restarted between two still knows, and `routeFor` gives the question the `turn` route,
  whose promise is the `wait` line (#2284). A subagent's answer goes to the parent the same way,
  naming the subagent: a resumed subagent would outlive the run. It takes no CLI path, whose lease would tell
  `ask` that some session submits prompts. Checked with `mod/e2e` case `print` (Claude Code
  2.1.317): the answer came with the next tool result, and the run exited 0.6 s after its turn.
  `pi -p` and `opencode run` do the same through the Pi extension and the opencode plugin (#2280).
  Both confirm a line the moment they submit it, which in a run that then exits loses it, so
  they hold it unconfirmed (`mod/hooks/unread.ts`) until the agent has read it: the line is in
  the messages about to go to the model, which Pi's `context` event and opencode's
  `experimental.chat.messages.transform` hook show after every other extension or plugin had its
  say. A message saved to the session (opencode's `message.part.updated`) is not enough: a run
  can end before the request. Only then do they confirm it, through the loop's `claim`, which
  drops a line a `wait` printed first; that round trip runs apart from the request. A confirmed
  line is kept for the run, so a poll that was in flight cannot submit it again. A line goes in
  only while the turn runs (Pi's `agent_start` to `agent_end`, opencode's `session.status` busy
  to `session.idle`), since an idle session would start a turn of its own with it. One that
  misses the turn stays unconfirmed for `wait`. Pi gets the line as a custom message
  (`pi.sendMessage`, `deliverAs: "steer"`), which queues into the running turn and only sits in
  the session when none runs; `sendUserMessage` runs Pi's input hooks first, and a run that ends
  meanwhile would start a turn with it. opencode gets it from `promptAsync` with the run's own
  agent and model (its latest user message's), so `--agent plan` stays in `plan`. Like
  `claude -p`, each sets no `STARBRIDGE_PI_ANSWERS` or `STARBRIDGE_OPENCODE_ANSWERS`, runs no CLI
  path and polls with 1 s holds, and its hello says `headless`, so its question gets the `turn`
  route and `ask` prints the `wait` line. opencode's loop starts at the run's first command, once
  the session's lookup succeeded and showed no parent, and takes the claim file interactive
  sessions take, so `opencode run --session <id>` and an interactive process showing that session
  do not both submit one answer. An opencode subagent's session gets no loop, as before.
  Limits: `promptAsync` has no way to bind a submit to the turn, so an answer sent in the
  milliseconds the turn ends may start a new one, which then runs to its end and stays unconfirmed
  until the agent has read it; another plugin that removes the answer's part after ours ran (the
  hook order is the config's) leaves it confirmed but unread, which no hook of opencode 1.19.6
  shows (a part marked `ignored` is skipped, and the claim an unread answer holds is freed when
  the run's turn ends); and an answer that comes while a `wait` is printing it is read
  twice, though confirmed once. Checked with real Pi 1.5.2 and opencode 1.19.6 against a stub
  model and agent: the answer reached the model's next request, was confirmed after it, and each
  run exited within 0.5 s of its turn; an answer after the turn was never submitted nor confirmed.
  `codex exec` has no route in.
- **Claude desktop on another machine** (#1428, #2107). Claude desktop starts a session over SSH
  with `--plugin-dir` copies of the plugins installed on the computer it runs on, synced without
  `hooks/`, and a `--plugin-dir` plugin replaces the installed one of its name. So where both
  computers have Starbridge, neither the mod nor the starbridge plugin's hooks would run in that
  session. On a machine whose Claude Code folder has `remote/` (Claude desktop's runs and copies),
  setup builds `starbridge-remote` from the two installed plugins' `hooks/` and loads it through
  `CLAUDE_CODE_PLUGIN_DIRS` in the user settings: a name no copy takes, since a same-named plugin
  from there loses its hooks module to the copy. Its hooks run through `remote.sh` and its mod
  checks the plugin's name, so both act only where the plugin is such a hookless copy, read from
  Claude Code's arguments; elsewhere the installed plugins act alone, and each hook runs once.
  It is not installed on the computer Claude desktop runs on, whose own copy would shadow it the
  same way. Without it, `ask`'s `wait` line and `status` name the hookless copies, read from the
  arguments of the process Claude Code's session record names.
- **T3 Code** (#2244). T3 runs each thread's harness itself and shows only the turns it starts
  or sees: the Codex daemon would run an answer in a hidden copy of the thread (#2101), the
  opencode plugin's `promptAsync` in a turn T3 never shows (#2237), and when T3 stops a thread's
  Claude Code, as its nightly update does, no mod is left to submit one. T3 gives each thread's
  commands `T3CODE_THREAD_ID`, so `ask` records the thread, and the agent posts the answer there
  with the `t3` on its own PATH, never one the asker names. It counts only for the session T3
  runs, which Starbridge reaches otherwise: a Claude Code session whose mod was seen at the ask,
  a Codex thread on an app's own app-server, an opencode or Pi session whose extension runs. So
  a `claude -p` or `codex exec` started inside the thread keeps its `wait`, a hook's question
  comes back through the hook, and `ask --wait` prints its answer itself. Claude Code's mod goes first since it puts an answer into a
  running turn, where T3 would hold it for the next one; the agent claims an answer before it
  sends, so the mod of the session T3 resumes does not submit it too. A send that fails is tried
  each minute, 30 times, and the answer stays for a `wait`.
- **Which harness asked** (#319, #320). Harnesses pass their variables to processes they start, so
  `ask` takes Codex, Pi or opencode over Claude Code when both are set, unless Claude Code runs as `claude
  -p`, the only way Codex and Pi start it. A Codex sub-agent asks under its root thread, since
  `codex queue` refuses sub-agent threads. Antigravity gives commands `ANTIGRAVITY_CONVERSATION_ID`
  and ranks after Codex, Pi and opencode, which sessions start for reviews, and before Claude Code;
  its card title is the one Antigravity generates, read from
  `~/.gemini/<product>/annotations/<id>.pbtxt` (#960).
- **A Claude Code session's name** (#970, #1181). `ask` sends the name the owner or Claude Desktop
  gave the session. Claude Code names the rest itself: `<directory>-<hex>` (`nameSource:
  "derived"`, `bridge-cse-<id>` under Remote Control), which says nothing, and later sometimes the
  first prompt cut at about 50 characters with "..." (`"auto"`). For those and for an unnamed
  session, `ask` titles the card with the first sentence of the session's first prompt, cut on a
  word boundary to 60 characters, read from its transcript past command, system, tool-result,
  compaction and peer lines. It reads up to that line and sends nothing else from the prompt.
- **Cursor** (#955) gives its agent's commands `CURSOR_AGENT=1`, so `ask` names the agent
  `cursor`. `cursor-agent` also gives them `CURSOR_CONVERSATION_ID`, the session; the IDE does
  not (2026.10), so a question from an IDE chat names no session. Codex, Pi, opencode and
  Antigravity win over Cursor, as over Claude Code: their variables name the session that runs
  the command.
- **Cursor's stop hook** (#956). Nothing else puts a message into a live Cursor chat: deeplinks
  only prefill the box, `--resume -p` runs in another process, and the Cloud Agents API is for
  cloud agents. So the hook holds while the conversation has a question open, through the local
  agent's session events as the mod reads them, or the server without one. The chat shows busy
  while it holds, and the owner may stop it there. The hold stops at 10 minutes, so a forgotten
  question does not keep a chat busy for good; then it returns the `wait` line as the follow-up,
  and the agent waits as anywhere else. `ask` promises a prompt only for a conversation whose
  `sessionStart` or `stop` hook greeted the local agent and whose `sessionEnd` has not said
  goodbye: a chat started before setup, or a resumed one before its first stop, gets the `wait`
  line, and so does `cursor-agent -p`, which runs sessionStart but no stop hook, so the hook greets
  nothing when `cursor-agent`'s arguments hold `-p`. A stopped or failed turn holds nothing.
  `cursor-agent` 2026.10.01 runs each stop hook twice at once with the same input, so a hold first
  claims the turn (conversation, generation and loop count) with an exclusive file; the other
  returns at once. Checked in a signed-in `cursor-agent` on 2026-10-09: the follow-up arrives as
  the next prompt.
- **Antigravity** (#961). Its commands get the language server's address and CSRF token, which
  `ask` hands to the local agent with the question. That server is internal and changed in
  1.2.2, but it is the only way into an idle conversation: its documented `Stop` hook can only
  hold a turn's end, keeping the session busy. So `ask` promises a prompt only when the agent
  reaches that server, never in `agy -p`, which it tells by its parent process's arguments. The
  plugin's `Stop` hook stays as the fallback: it hands over answers that came in, and holds the
  end of a turn up to 10 minutes for a question marked waiting that has no route. While the agent
  runs, it leaves out an answer the agent sends through the language server, until the agent
  gives up on it, or the answer would arrive twice (#1278); and it marks answers taken only once
  it printed them, so a hook cut short loses none (#1287). The token stays in the machine's state
  file, readable by its owner only, like the process it came from.
- **Pi and opencode** append their rule (`plugin/rules/pi.md`, `opencode.md`) to the system prompt and run the mod's own
  answer loop (`agent.ts`, `poller.ts`, `switch.ts`). opencode gives commands no session id, so
  its plugin sets `STARBRIDGE_OPENCODE_SESSION` through `shell.env`. After opencode restarts, the
  plugin resumes the loops of sessions still expecting an answer (#398); two processes showing one
  session claim each answer with an exclusive file before submitting (#399). A loop confirms an
  answer only once opencode took it, and a claim never marked submitted, left by a process that
  died, is taken over after a minute.

## Skill and rule

- The `starbridge` plugin's `SessionStart` hook adds the rule as context, so setup edits no
  instruction file. Codex gets it the same way from the Starbridge Codex plugin (#949), which
  replaced pasting the rule into `AGENTS.md`. Codex 0.160 installs plugins only from a
  marketplace, so setup writes a local one in `$CODEX_HOME/starbridge` and runs `codex plugin
  marketplace add` and `codex plugin add starbridge@starbridge-cli`. The hook runs the script in
  that folder, not the copy in Codex's plugin cache: Codex asks the owner to trust each new or
  changed hook, so a release that changes the rule rewrites the script and keeps the trusted
  hook. A change to the plugin's `hooks.json` raises its version, and `setup --refresh`
  reinstalls it. Antigravity has no session-start hook; its plugin carries the rule as an
  `always_on` rule in `rules/`, which loads in every conversation (#959). Starbridge is how an
  agent reaches its user: a card for a decision that is
  theirs, a question before ending a turn on work that waits on them, `starbridge run` around commands
  that block them. Everything else the agent decides. It asks in the terminal only when
  `starbridge` fails (#121). A quick question may use the harness's own ask tool where it races
  the devices (#848), which the harness's rule names; a decision read cold, or needing links or
  images, stays a card (#911). That question becomes the card's title, and with no context field
  agents put their findings in it, so the hook cut it at 300 characters and repeated it in the
  context (#1084). Agents still write long ones: of 314 questions on the dev box, 61% passed 70
  characters and 12% passed 300. So for a question past 70 characters, from the question tool of
  any harness, the hook titles the card with its last sentence that asks within 70 characters,
  and the whole question leads the context, read as written (#1085, Tom's pick). That titled 125
  of the 191 long ones. A question with no such sentence stays the title, cut at 300 as before.
  The hook refuses no question: a refusal also closes the terminal picker and costs the agent a
  retry. The rule of each harness with an ask tool says to end its question with the question
  itself, in 70 characters at most: worded as "a sentence that asks … which titles the card",
  Haiku asked which title the card should get (#1499).
- One skill, a rule per harness (#1063). Every harness reads the same `SKILL.md`, which names no
  harness: an agent in one never reads another's lines, the eval tests one text, and the file
  stays plain agentskills.io for any harness that reads it. What differs by harness reaches the
  agent in one of two places. What it must know before its first call goes in its session-start
  rule: `plugin/rules/template.md` with only that harness's ask tool (none for Cursor, whose
  `askQuestion` fires no hooks), rendered by `bun cli/scripts/rules.ts` into the committed `plugin/hooks/rule.md` (Claude Code's plugin) and
  `plugin/rules/<harness>.md`, which setup, the Pi package and the opencode plugin read; a test
  checks that they match the template and that none names another harness. The rest comes from
  the CLI's output when it applies, at no standing cost: `ask` prints how this session gets the
  answer, Codex's queued prompt names the command that prints it, `ask --answer-in` says to
  settle when the page answers, and `run` in Codex's sandbox (`CODEX_SANDBOX_NETWORK_DISABLED=1`)
  starts nothing and says to run it again with escalated permissions, so a command that takes
  over the screen runs once. Per-harness skills, or reference files per harness, would cost the
  same or one more read per use, and multiply what the eval must cover.
- A question answers cold: its options answer it, and its context runs two to five lines, the fact
  that forces the choice, then one line per option saying what it changes. Links and images only
  when they help; one question per card. The first option is
  the agent's default (#191).
- A card reads in seconds on a phone (#969): the owner should decide in one read, without a
  scroll. On a 360 px screen the context runs about 40 characters a line and about 450 fit above
  the options, and a notification shows only the question and the context's first line. So the
  question stays within 70 characters, the context within 450, starting with the fact that
  forces the choice; each option gets a line led by its label in bold unless the line would say
  nothing (names to pick from), and labels stay within 18 characters, where buttons still sit
  side by side. Plain words and numbers, after Tom's unslop rules. In 225 cards agents posted before this, the context's median was 430 characters and
  one in ten hid its options.
- A reworded or reposted card withdraws the one it replaces in the same step, and a typed reply
  that is itself a question gets a new card restating the choice, never one about "the last
  card": a week's transcripts (2026-10-04 to 10-10) left about 8 superseded cards open, and one
  question asked 4 times in 7 minutes (#1068).
- Agents also wrap, unasked, any command that blocks the owner or needs them at the machine, and
  always give a reason (#60).
- A card cannot approve an action the agent's own guidelines say needs the owner's yes in the
  chat (account settings, external messages, purchases, deleting data): its answer reaches the
  agent as tool output. The agent asks in the chat, or the card says the yes must come there
  (#680).
- Cursor (#954): a `sessionStart` entry that setup adds to `~/.cursor/hooks.json` runs the same
  script, copied to `~/.cursor/starbridge`, with `cursor`, which prints `{"additional_context":
  <plugin/rules/cursor.md>}`; Cursor adds it to the session's context. Setup merges its entries into the
  owner's file and knows them by that folder in their command; uninstall removes only those. A
  file that does not parse, such as one with comments, is left as it is, and setup prints what to
  add. Cursor's rule names no ask tool: its `askQuestion` fires no hooks, so `starbridge ask`
  stays the way to the phone.
- `cursor-agent` also runs installed Claude Code plugins' hooks, Starbridge's among them (#958).
  Their input is Cursor's and carries `cursor_version`, which Claude Code never sends, so the
  Claude Code plugin's hooks step aside there and setup's Cursor hooks run: the rule comes once, and
  no Claude Code settle runs for a Cursor conversation.
- There is no Starbridge rules file (#126). Users tell agents what else to ask or report in the
  agents' own instruction files; `docs/tell-your-agents.md` says where.
- `evals/skill` checks the skill with real sessions of each harness on the smallest models.

## The harness's own ask tool

- Claude Code (#848): the picker races the devices, as permission prompts do. The question shows
  in Claude Code's own picker (terminal, desktop app, the Claude app through Remote Control) and
  on the devices at once; the first answer wins and the other side is settled `elsewhere`. Until
  #848 a `PreToolUse` hook answered the call with "ask through `starbridge ask`" (#121, #200), so a
  quick question at the desk still went only to the phone. The picker is a permission dialog, so
  the plugin's `PermissionRequest` hook takes it whatever the permissions setting: one waiting
  card per question, held from the session's answer loop, and once each has a device's answer it
  allows the call with those answers, which closes the picker (a multi-select answer as its
  labels, which Claude Code joins, #2061). An answer in the picker sends the hook nothing, so
  `PostToolUse` on `AskUserQuestion` settles the cards; Esc sends SIGTERM, as does Claude Code's
  hook timeout, so the hook has its own entry with a day's timeout and withdraws its cards 10
  minutes before it, when no answer could reach the picker any more. The generic
  `PermissionRequest` entry excludes `AskUserQuestion` by its matcher. The plugin dropped its `PreToolUse` entry
  once the server refused CLIs before 0.1.1 (#1625); the CLI's `hook ask-user` still prints
  nothing for plugins before that.
- Claude Code's extended questions (2.1.299+, #2061). The desktop app and SDK sessions with
  `CLAUDE_CODE_QUESTION_EXTENDED` let the agent add a call `title`, a question `description`
  and a `kind`: `"text"` (no options) or `"number"` (`min`, `max`, optional `step`,
  `defaultValue`, `unit`); an option's `description` becomes optional. Options in either mode may
  carry a `preview`, markdown in the terminal and HTML in the desktop app
  (`CLAUDE_CODE_QUESTION_PREVIEW_FORMAT=html`, which the hook inherits). The title and
  description lead the card's context, since a card has no other place for them. A number
  question is a typed-reply card that states its range, unit and default; a reply outside the
  range or off its step is asked again on a new card that says why, because Claude Code takes
  the hook's answer without checking it. Answers go back keyed by the question: a number as a
  string without its unit, as the picker's own. Previews follow the options as plain
  text, HTML stripped of its tags, so the context limit cuts a long preview rather than the
  options. A typed reply to a multi-select question, here or in opencode or Pi, is read as its
  labels only when it names nothing else, each label matched whole before the reply is split on
  commas, so a label with a comma in it stays one. A number card asked again after `hook
  settle` closed the picker is settled as answered elsewhere at once, since no answer can reach
  the picker. A picker's hook settles only the cards it posted: one still polling after the keyboard
  answered its picker (Claude Code tells it nothing) leaves the session's next picker's cards open
  (#2314). A multi-select question still shows one card with a typed reply.
- Claude desktop's next-step box (#2118): a session the desktop app runs may end its turn with
  `mcp__ccd_turn__wrap_up` (`recap`, and optionally `ask` with `actions` of `label` and
  `message`), which the app shows as a box with one button per action; a click sends that
  action's `message` as the next prompt. The owner took such boxes for cards that never came. So
  the plugin's `PostToolUse` hook on the tool posts a box that asks as a card for the session,
  already waiting: `ask` the question, `recap` before it, the labels its options, and the answer
  comes back as a prompt like any card's. The session's next prompt, a click in the box or
  anything typed, settles it `elsewhere` (`UserPromptSubmit`, started only while the config
  folder's `next-steps-open` names the session); the turn's own end leaves it open, since the box
  ended the turn on the question. A box without `ask` posts nothing.
- opencode (#345): each `question` call becomes one Starbridge question per question, already
  waiting, and the answers go back into the call through `POST /question/{id}/reply`. The first
  answer, on a device or at the keyboard, wins; the other side is settled `elsewhere`. A question
  with more than 4 options or a label over 100 characters takes a typed reply.
- Codex (#951): `request_user_input`, which 0.160 offers only in Plan mode, races the devices
  as Claude Code's picker does. Codex's hooks cannot answer it, but the TUI runs its sessions in
  the app-server daemon, which sends the picker's `item/tool/requestUserInput` to every client of
  the thread, replays a pending one to a client that joins later, and takes the first answer.
  So the plugin's `PreToolUse` hook on the tool starts a detached `hook question --agent codex
  --race` and returns: a hook that held would hold the picker back. The race joins the thread
  over the daemon's control socket (WebSocket JSON-RPC), only when the daemon has it loaded, since
  resuming a `codex exec` thread there would load it. It posts one waiting card per question,
  held from the session's answer loop, and answers the request once each has a device's answer,
  a typed reply as the TUI's `user_note:`. `serverRequest/resolved` first, or the end of the
  turn, settles the cards `elsewhere`. A secret question stays at the keyboard, and so does every
  question on Windows, where Node reads a socket path as a named pipe.
- Pi has no built-in ask tool. Most Pi users add `ask_user_question` from
  @juicesharp/rpiv-ask-user-question (#966), whose `rpiv:ask-user:prompt` event posts each
  question, already waiting, as opencode's do. The tool returning, whoever answered, settles the
  questions still open as answered elsewhere. From 2.13.9 the package takes an answer on its
  `rpiv:ask-user:answer` event (juicesharp/rpiv-mono#207), keyed by the `toolCallId` its prompt
  event now carries, so the Pi extension sends a device answer that way: questionnaires open at
  once each get their own, and the verdict on `rpiv:ask-user:answer-result` says whether it took
  (#1516). A verdict of `not_found` means the questionnaire closed meanwhile, so nothing follows.
  A prompt without `toolCallId` is an older release, which takes no answer from outside: the
  extension wraps `ctx.ui.custom`, which Pi shares among extensions, and keeps the `done` of the
  dialog the package opens right after its `rpiv:ask-user:blocked` event, so a device answer
  closes it as a keyboard submit does. Arming on that event, not on the prompt, leaves other
  extensions' dialogs alone. Where neither works (Pi's RPC mode, `unsupported_host`, or an answer
  the package refused), the answer reaches the agent as a follow-up message once the
  questionnaire closes at the keyboard.
- Antigravity (#962): each `ask_question` call becomes one Starbridge question per question,
  through `hook question` as opencode's, and the answers go back into the waiting step through
  its language server; a reply that names no option becomes the write-in. The first answer wins,
  as with its approvals below.

## The harness's own notifications

A question can reach the owner twice: from Starbridge and from the harness (Discussion #846).
Setup turns none of them off (#2257, card d_scorpion-toy-lecture), since no harness has a
question-only notification that setup can switch without losing something Starbridge does not
carry:

- Claude Code's Push when actions required (`inputNeededNotifEnabled`) sends the Claude app
  permission prompts and questions. It is an account preference on Anthropic's server that only
  `/config` changes; the user settings only mirror it. So once permission prompts are on, setup
  and `config permissions on` print where to turn it off, when the settings show it on. With
  prompts off, that push is the phone's only word of a prompt.
- Claude Code's local notifications, opencode's `attention` and Antigravity's bell each come from
  one switch that also carries the end of a turn, which nothing else reports.
- Codex's `plan-mode-prompt` notification carries both `request_user_input`, which Starbridge
  races, and the plan's "Implement it?" prompt, which it does not; its approval notification opens
  only once the permission hook lets go, when the owner sits down or the devices did not answer.
- Cursor's single `notifications` switch covers its approvals and `askQuestion`, neither of which
  reaches Starbridge (#957). Pi has none built in, and Claude desktop's switches live in the app on
  the computer it runs on.

`docs/notifications.md` lists how to turn each off by hand. Nothing is changed, so uninstall has
nothing to restore.

## Permission prompts

Off by default (#124): the Claude app already shows prompts for Remote Control sessions, and the
gain is every session, machine and agent in one place. Setup asks once, Enter saying no (#2111);
`starbridge config permissions on|off` changes it.

**Cursor prompts are impossible today** (#957). Cursor's `beforeShellExecution`, `beforeMCPExecution`
and `preToolUse` hooks may answer `allow`, `deny` or `ask`, but `cursor-agent` 2026.10.01 honours
only `deny` and `ask`: after an `allow` it still shows its own "Run this command?" dialog, and
`-p` still rejects the call (run 2026-10-09, signed in). A device could block a call but never
approve one, and its dialog opens only once the hook lets go, so the two cannot race either.
Cursor's prompts stay at the keyboard, and Starbridge adds no hook before every call. A device
that can only deny would need cards without Allow, which no client has.

What else Cursor does not allow (2026.10), so it stays short of Claude Code: answering Cursor's
own `askQuestion` from a device, since it runs no hooks; delivering an answer into a chat except
when its turn ends (`stop`), and in `cursor-agent -p`, which runs no stop hook, not at all; and
naming the conversation from a command the IDE runs, which gets no conversation id. Not checked:
the Cursor IDE, which this machine does not run.

- **Claude Code** (#57). A `PermissionRequest` command hook (600 s) races the dialog. Its input has
  no `tool_use_id`, so the hook settles a call by the hash of its `tool_input` on `PostToolUse`,
  `PostToolUseFailure` and `PermissionDenied` (a call that runs and fails fires only
  `PostToolUseFailure`, #847), and all of a session's prompts on `Stop` and `SessionEnd`. A Yes at
  the keyboard tells the hook nothing until the call ends, so a long command left its card
  answerable on the phone for the whole run (#866): while it holds a Bash prompt, the hook watches
  for the call's shell (a process under Claude Code started after the prompt, whose arguments
  carry the command as `eval '…'`) and settles the prompt when it starts. Other tools, and
  Windows, still settle when the call ends. Both
  tool hooks run a shell check that starts the CLI only while the CLI marks an unexpired prompt
  open (`<config>/permissions-open`, written with the state): starting it on every tool call cost
  about 50 ms and 50 MB, prompts on or off (#517). "This session" and "always" are offered only
  for `addRules` and `addDirectories` suggestions whose rules fit in full; a `setMode` suggestion
  changes more than the call, so it stays at the keyboard. A deny with no message tells the agent
  the owner denied it.
  In a T3 Code thread with Full access the hook posts nothing (#2393): T3 refuses at once the
  removals Claude Code still asks about, and no signal tells the hook, so each card waited for an
  answer nobody used. The cost: a prompt from an `ask` rule shows there in T3 only.
- **Codex** (#950), through the Starbridge Codex plugin's `PermissionRequest` hook (600 s), whose
  output schema is Claude Code's. Codex runs the hook before its own dialog and opens the dialog
  only once the hook returns without a decision, so the two cannot race. The hook hands over to
  the keyboard instead, by presence (#848): with the owner at this machine it returns at once and
  posts nothing; otherwise it holds the prompt for the devices and lets go, settled `keyboard`,
  as soon as the owner sits down, within the agent's 10 s presence read. Without presence, or
  without the agent, it holds until its 570 s run out and the dialog opens; `config permissions
  on` says so. Interrupting the turn kills the hook, so the plugin's `Interrupt` and `Stop` hooks
  settle the session's prompts. Codex rejects `updatedPermissions` from this hook, so devices
  offer Allow once and Deny. A Codex `apply_patch` shows the files it touches.
- **Pi** (#232, #288), through pi-permission-system's authorizer chain: the link `starbridge`,
  once it is named in `authorizerChain`. Setup adds it when pi-permission-system is installed, and
  a yes to permission prompts (setup's question or `config permissions on`) adds it with no Pi
  question of its own (#2130, card d_sound-jeans-argue). Uninstall takes the link out, since it
  names an extension uninstall removes, and only the rules setup recorded adding: one the owner
  had stays. A link cannot allow for the session, so devices
  offer Allow and Deny. Asks on the `path` and `external_directory` families stay at the keyboard,
  since pi-permission-system drops a link's allow there. The devices see the whole command line
  an Allow runs, not only the command of it that asked (#488). While the devices hold the prompt
  Pi shows "Answer here", which takes it back.
- **opencode** (#300): every prompt publishes `permission.asked`, and the plugin answers through
  `POST /permission/{id}/reply`. The first answer wins. `opencode run` rejects every prompt itself.
  The devices see what an Allow approves (#489): an `edit`, which its edit, write and apply_patch
  tools ask, as `{file_path, diff}`, the path first so it stays the summary and naming where an
  apply_patch move takes a file and which files it deletes; an `external_directory` ask from the
  shell as its directories and command; any other permission with its metadata. An MCP call shows
  only the tool's name, since the event carries none of its arguments.
- **Antigravity** (#962). Its `PreToolUse` hook cannot approve (Platform facts), so the local
  agent does it the way Antigravity's own other devices do: it reads, every second, the newest
  steps of each running conversation on the language servers it has a route to, and posts a
  step waiting for an approval through `hook permission`, a command shown as Claude Code's Bash
  is. A device's answer goes back through `HandleCascadeUserInteraction`, once only, since a
  scope beyond the call would need Antigravity's own rule syntax; a keyboard answer ends the step,
  which stops the hook as SIGTERM does. A route comes from any `starbridge` command run in that
  Antigravity process (`ask` included), since only commands get the token, and a hook cannot make
  a session run one (`PreInvocation` drops an injected `toolCall`). So with prompts on, until a
  conversation has run one, the plugin's `PreInvocation` hook tells the agent at each turn's start
  to run `starbridge hello`, and its `PreToolUse` denies the first other command once with the
  same words, which a model that passed over the first has to read (#962; the owner chose this
  over waiting for the session's first `ask`). One extra command per conversation; with no local
  agent, or prompts off, neither happens, and the next turn asks again, since both pass: the
  agent may start after Antigravity at login, or the owner turn prompts on later (#1336). The app
  and the IDE are untested.
- **A stalled server never holds a prompt** (#260): deadlines and SIGTERM cut every request the
  hook makes. When a hook dies mid-hold, the local agent settles its prompt as answered at the keyboard
  (#400).
