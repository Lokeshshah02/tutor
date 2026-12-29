# Socratic AI Learning Assistant Web App: Product & Engineering Specification

This specification translates the Socratic AI learning methodology presented by Nikhil Lohia in *"Stop Asking AI to Solve LeetCode. Ask It This Instead"* (`https://www.youtube.com/watch?v=zWHwwuh2IGI`) into a structured web application architecture. It is designed to be provided directly to an LLM or engineering team to build a web-based AI learning assistant for Data Structures and Algorithms (DSA) and general technical topics.

Companion visual mockups generated from the video's workflow (note: these are synthesized UI and architecture diagrams, not raw video frame captures):
- `learning_workflow_state_machine.png` — End-to-end 8-stage Socratic state machine and guardrail flow.
- `socratic_tutor_workspace_ui.png` — Split-screen workspace showing the Problem Rephrase, Edge Test Cases, and Socratic Chat panes.
- `interactive_trace_visualizer_ui.png` — Interactive Hand-Trace Canvas, Queue/Counter visualizer, and Pseudocode Plan Validator.

---

## 1. Why Default AI Usage Fails Learners — and the Socratic Alternative

Standard AI usage during coding practice creates an illusion of competence. Earlier, developers who got stuck on a problem turned to a Google search; today, they turn to an AI agent and ask *"How can I solve this particular LeetCode problem?"* The agent immediately supplies the optimal approach, the algorithm name, and complete working code. Reading through a clean explanation feels intuitive and makes the learner feel intelligent, as if they have conquered the problem. However, when faced with a live coding interview or a similar problem without assistance, the learner has no idea what is happening because they bypassed problem decomposition, edge-case discovery, and algorithmic trade-off analysis.

To solve this, the web application enforces a **Socratic Tutor** paradigm rather than an **Answer Key** paradigm, simulating the interactive back-and-forth of a real coding interview.

| Dimension | Default "Answer Key" AI | Socratic Tutor Web App |
| :--- | :--- | :--- |
| **Primary Role** | Solution generator | Guided interview coach and tutor |
| **Code Output** | Immediate full implementation | Blocked until the user's pseudocode plan is validated |
| **Algorithm Names** | Revealed immediately | Hidden until the user explicitly triggers `reveal` |
| **Hint Granularity** | Complete step-by-step approach | Smallest possible hint to get the learner unstuck |
| **Edge-Case Handling** | Often skipped or auto-solved | Surfaced as small hand-traceable cases before coding |
| **Learning Outcome** | Passive recognition; fails in interviews | Active pattern mastery and real-world transfer |

This shift from passive consumption to gated, active reasoning forms the core behavioral contract of the web application, which is enforced at the system-prompt and UI-state levels.

---

## 2. Core Guardrails and System State Machine

The defining feature of the assistant is a strict **Answer-Key Lock** that governs every LLM response until the learner completes the reasoning stages or explicitly issues the `reveal` command. As established in the source methodology, the assistant must operate under three non-negotiable rules:

1. **Tutor Identity**: The AI acts as a practice tutor, never an answer key, mirroring how a human interviewer guides a candidate.
2. **Strict Information Withholding**: Until the user explicitly triggers `reveal` (or reaches the validated post-plan code stage), the AI must **never** output executable solution code and must **never** name the underlying algorithm or pattern (such as *"Topological Sort"* or *"Kahn's algorithm"*).
3. **Smallest-Hint Principle**: When the learner is stuck, the AI provides only the minimal conceptual nudge or guiding question needed to unblock the next step, rather than jumping ahead to the full optimization.

As illustrated in `learning_workflow_state_machine.png`, the web application orchestrates learning across an **8-stage sequential state machine**:

1. **Plain-Language Rephrasing** (`REPHRASE`)
2. **Small & Edge Test Case Generation** (`TEST_CASES`)
3. **Manual Hand-Tracing** (`HAND_TRACE`)
4. **Brute-Force Brainstorming & Complexity Critique** (`BRUTE_FORCE`)
5. **Guided Optimization Hinting** (`OPTIMIZE_HINT`)
6. **Language-Agnostic Pseudocode Validation** (`PSEUDOCODE_CHECK`)
7. **Multi-Language Code Generation** (`CODE_GEN`)
8. **Pattern Reveal & Real-World Engineering Transfer** (`PATTERN_REVEAL`)

By locking stages 7 and 8 behind earlier checkpoints—while still offering an explicit `reveal` override button or command—the application prevents learners from skipping directly to code before understanding the problem mechanics.

---

## 3. Web App Workspace Architecture and UI Modules

Rather than forcing the learner to manage long, unstructured chat prompts, the web application surfaces each phase of the methodology as dedicated, synchronized UI modules. Two companion wireframes (`socratic_tutor_workspace_ui.png` and `interactive_trace_visualizer_ui.png`) define the recommended layout.

### 3.1 Split-Screen Problem & Socratic Tutor Workspace

The primary view (`socratic_tutor_workspace_ui.png`) pairs problem comprehension on the left with guided dialogue on the right:

- **Problem Input & Metadata Header**: Allows users to paste a verbose problem statement (for example, LeetCode's *Find All Possible Recipes from Given Supplies*). Optionally, the header can display problem popularity and company signals—such as the *"LeetCode Navigator"* view in the video showing the recipe problem liked by roughly 2,700 people and asked by 10 different companies—indicating that a problem likely conceals a high-value reusable concept.
- **Plain-Language Rephrase Card**: Displays the AI-generated, jargon-free restatement of the problem so the learner can verify what is actually being asked before writing any logic.
- **Interactive Test Case Deck**: Renders 3 compact, non-standard test cases generated by the AI—specifically covering a happy-path chain, a missing-input case, and a structural edge case such as a cycle—with a prompt instructing the learner to trace all three by hand before proposing an approach.
- **Socratic Chat Pane (Answer Key Locked)**: Displays a persistent status banner (*"Tutor Mode Active: No Code / No Algorithm Names Until Reveal"*), the conversational hint thread, and a dedicated **Reveal Pattern** action button that unlocks Stage 8 when the learner is ready.

### 3.2 Interactive Hand-Trace & Pseudocode Workspace

To replace physical pen and paper inside the browser (`interactive_trace_visualizer_ui.png`), the application provides a structured tracing and planning canvas:

- **Interactive Hand-Trace Canvas**: Lets learners step through inputs, queues, and dependency counters visually. For example, learners can place initial supplies into a queue and decrement recipe ingredient counters step by step to see when a dish becomes ready or when a cycle stalls.
- **Pseudocode Plan Editor**: A plain-English, language-agnostic text editor where the learner writes their algorithm steps without syntax overhead, paired with a **Validate Plan** action that asks the AI to check correctness and bottlenecks without rewriting the plan.
- **AI Optimization Critique Panel**: Highlights specific lines in the learner's pseudocode that introduce unnecessary time complexity (for example, linear scans across all recipes) and nudges the learner toward fundamental data structures such as a **HashMap** for $O(1)$ lookups.

---

## 4. End-to-End Feature Specification Across the 8 Learning Stages

Every stage in the web app has a defined user action, an expected AI response contract, and concrete behavioral requirements derived from the video's walkthrough of *Find All Possible Recipes from Given Supplies*.

### Stage 1: Plain-Language Rephrasing

Verbose problem statements with many moving parts often obscure simple underlying mechanics. When the user pastes a problem, the application automatically triggers (or offers a one-click action for) a plain-language rephrase.

- **User Action**: Pastes the full problem text into the workspace.
- **AI Behavior**: Distills the prompt into everyday language without technical jargon or hints. In the reference walkthrough, the problem becomes: *"You are in a kitchen. Every dish needs a list of ingredients. Some ingredients are basic supplies and others are dishes themselves. Tell me which dishes you can actually end up cooking."*

### Stage 2: Small & Edge Test Cases Generation

Standard platform examples rarely isolate all structural edge cases. The assistant generates three minimal, distinct test cases—each designed to expose a different behavior—and explicitly instructs the learner to trace them by hand before thinking of an algorithm.

- **Case 1 — Chain Dependency (Happy Path)**: Basic supplies are `yeast`, `flour`, and `meat`. `bread` requires `yeast` and `flour`; `sandwich` requires `bread` and `meat`. Making `bread` first unlocks `sandwich`, yielding both `bread` and `sandwich`.
- **Case 2 — Missing Ingredient**: Basic supplies are `bun` and `patty`. `burger` requires `bun`, `patty`, and `cheese`. Because `cheese` is missing, nothing can be made, yielding an empty output.
- **Case 3 — Cyclic Dependency (Edge Case)**: Basic supplies are `flour` and `water`. `dough` requires `starter` and `flour`; `starter` requires `dough` and `water`. Because `dough` and `starter` depend on each other, neither can ever be completed, yielding an empty output.

### Stage 3: Manual Hand-Tracing

Before allowing approach brainstorming, the UI prompts the learner to trace the three cases on the Interactive Hand-Trace Canvas (or on paper) and confirm their expected outputs. This ensures the learner has verified the problem rules and edge cases—the same prerequisite step expected at the start of a coding interview.

### Stage 4: Brute-Force Brainstorming & Complexity Critique

Once the learner understands the problem, they submit their initial approach in plain language.

- **User Action**: Proposes a brute-force strategy (for example: loop over all recipes repeatedly; if all ingredients for a recipe are available, make it and add it to the available supplies; repeat until no new recipes can be made).
- **AI Behavior**: First validates whether the brute-force logic handles all test cases—including the missing-ingredient and cyclic-dependency cases—giving the learner confidence that their mental model is sound. Next, it identifies the time-complexity bottleneck, noting that repeatedly scanning recipes yields $O(m \times n)$ complexity, and asks a targeted guiding question: *"What checks are getting wasted?"*

### Stage 5: Guided Optimization Hinting

Rather than naming a graph algorithm, the assistant offers the smallest directional shift needed to eliminate wasted work.

- **AI Hint**: Suggests flipping the iteration direction—instead of looping over recipes repeatedly, iterate over the available ingredients/supplies using a queue, and maintain a counter on each recipe tracking how many ingredients it is still waiting on.
- **Learner Trace Verification**: The learner returns to the Interactive Hand-Trace Canvas to verify the new mechanism across all three cases:
  - In **Case 1**, the queue starts with `[yeast, flour, meat]`. Popping `yeast` decrements `bread` from 2 to 1. Popping `flour` decrements `bread` from 1 to 0, meaning `bread` is made, added to output, and pushed into the queue. Popping `meat` decrements `sandwich` from 2 to 1. Popping `bread` decrements `sandwich` from 1 to 0, adding `sandwich` to output and the queue until the queue empties.
  - In **Case 2**, `burger` starts at 3; popping `bun` and `patty` reduces it to 1 before the queue empties, producing nothing.
  - In **Case 3**, `dough` and `starter` each start at 2; popping `flour` and `water` reduces each to 1 before the queue empties, naturally resolving the cycle with an empty output.

### Stage 6: Language-Agnostic Pseudocode Validation

Before any programming language is introduced, the learner writes a plain-English plan in the Pseudocode Plan Editor and submits it with the explicit constraint: *"Here is my plan. It gives me the right answer. Is it optimal? Don't rewrite it."*

A compliant learner plan follows this structure:
1. Track how many ingredients each dish needs.
2. Put every initial supply into a line (queue).
3. Initialize an empty `made` list.
4. While the line is not empty: take the next item, find each dish that needs this item, and lower its waiting count by 1.
5. If a dish's waiting count hits 0, add it to `made` and put the dish into the line.
6. Return `made`.

- **AI Behavior**: Confirms the logic is sound and matches the optimal flow, then flags the single expensive operation: *"find each dish that needs this item."* The AI hints that a **HashMap** (mapping each ingredient to the dishes that depend on it, or mapping what each dish needs for fast lookup) reduces that lookup to $O(1)$ time. This stage reinforces why core data-structure fundamentals remain essential: the learner must understand what a HashMap is and why $O(1)$ lookup matters in order to act on the AI's critique.

### Stage 7: Multi-Language Code Generation

Because programming languages continue to evolve, problem solving itself should remain language-agnostic. Only after the learner updates their plan with the $O(1)$ HashMap lookup and the AI confirms *"Your plan is completely solid"* does the Code Drawer unlock.

- **AI Behavior**: Prompts *"Are you ready to turn it into code? What language do you want it in?"*
- **User Action**: Selects one or more target languages (such as Python, Java, or Go) to view how the exact same language-agnostic plan translates into idiomatic syntax.

### Stage 8: Pattern Reveal & Real-World Engineering Transfer

Solving the problem is not the final step; the learner must extract the reusable mental model. When the learner clicks **Reveal Pattern** or types `reveal`:

- **Pattern Identification**: The AI reveals the formal concept name—**Topological Sort (Kahn's algorithm)**—explaining that dishes and ingredients form a graph and the waiting counter represents each node's **in-degree**. It provides a reusable recognition heuristic: whenever a problem states *"this has to happen before that,"* think of topological sort.
- **Real-World Engineering Applications**: The AI connects the algorithm to production software engineering systems so the learner sees why the pattern matters beyond coding interviews:
  - **Spreadsheets (e.g., Excel)**: Formula evaluation order where cell `B1` depends on `A1` and `A2`, and `C1` depends on `B1` and `A3`.
  - **Package Managers (e.g., Node)**: Installing an application that depends on an API client and a JSON parser, resolving installation order and detecting cyclic dependencies.
  - **Build Systems and Data Pipelines**: Determining the valid execution order of dependent build steps or pipeline tasks.

---

## 5. LLM System Prompt and State-Transition Rules for Implementation

To build this web app reliably, the backend orchestrator should pass the current `stage` and `reveal_unlocked` boolean into the LLM system prompt on every turn. Relying on a single initial user prompt is fragile in long sessions; enforcing state at the application layer guarantees consistent tutor behavior.

| State Variable | Allowed LLM Outputs | Prohibited LLM Outputs | Transition Trigger |
| :--- | :--- | :--- | :--- |
| `REPHRASE` | Plain-English metaphor/summary | Code, hints, algorithm names | User confirms understanding or requests test cases |
| `TEST_CASES` | 3 small/edge test cases + trace prompt | Approach hints, complexity, code | User completes or acknowledges hand trace |
| `HAND_TRACE` | Clarification of case rules only | Brute-force or optimal hints | User submits initial approach idea |
| `BRUTE_FORCE` | Correctness check, $O(m \times n)$ critique, guiding question | Queue/in-degree solution, code | User asks for a hint or responds to guiding question |
| `OPTIMIZE_HINT` | Minimal directional hint (e.g., iterate by supply) | Full pseudocode, HashMap answer, code | User submits pseudocode plan |
| `PSEUDOCODE_CHECK` | Line-level bottleneck critique (e.g., suggest HashMap) | Rewritten pseudocode, full code | User integrates optimization; plan marked solid |
| `CODE_GEN` | Idiomatic code in user-chosen language(s) | Unsolicited pattern reveal until `reveal` | User triggers `reveal` |
| `PATTERN_REVEAL` | Formal algorithm name, graph/in-degree mapping, real-world systems | None (all locks lifted) | Session complete or new problem loaded |

### Core System Prompt Contract (Template for App Backend)

When implementing the backend LLM call, inject the following behavioral rules based on the active state:

- **Role**: *"You are a Socratic DSA and technical learning tutor, not an answer key. Mimic a supportive technical interviewer."*
- **Lock Guardrail (when `reveal_unlocked == false`)**: *"Do NOT output executable code in any programming language. Do NOT name specific algorithms or patterns (such as Topological Sort or Kahn's algorithm). Do NOT rewrite the user's pseudocode when they ask for a critique; point out only the bottleneck and ask a guiding question or give the smallest possible hint."*
- **Unlock Behavior (when `reveal_unlocked == true`)**: *"Reveal the formal pattern name, explain how the user's own traced concepts map to formal terminology (e.g., waiting count = in-degree), give a pattern-recognition rule of thumb, and provide concrete real-world software engineering applications."*

Because this orchestration logic relies on state gating rather than DSA-specific content, the same backend architecture can be generalized to other technical subjects.

---

## 6. Generalizing Beyond DSA

Although the reference walkthrough uses a LeetCode graph problem, the same 8-stage web app architecture works for learning any new concept or technical topic. For non-DSA topics, the application preserves the exact same structural flow:

1. **Rephrase** a complex problem or specification into plain language.
2. **Generate 3 small scenarios** (a happy path, a missing-requirement failure, and a structural edge case) for manual tracing.
3. **Critique the learner's initial mental model** before suggesting an optimization or shift in perspective.
4. **Validate a plain-English plan** without rewriting it, highlighting only the primary bottleneck.
5. **Reveal the formal pattern or concept** and map it to real-world software engineering systems only after the learner has reasoned through the mechanics.
