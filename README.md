# Emily AI

Context-aware conversational companion (pt-BR) with persistent memory, a dialogue state machine, a command system with confirmations, and an independent personality policy.

```
npm install
npm start            # chat (EMILY_FAST=1 skips typing delays)
npm test             # 20 tests
npm run typecheck
```

Chat commands: `exit`, `/status` (mood + dialogue state), `/memory` (what she remembers).
Things to try: `lembra que meu aniversario eh dia 10 de maio`, `qual meu aniversario?`, `eu moro em Recife` then `na verdade eu moro em Natal`, `esquece onde eu moro`, `me lembra de ligar pra mae amanha as 9`, `me chama de bebe`, `para de usar emoji`, `vou sair` (she asks with whom).

Optional LLM: set `ANTHROPIC_API_KEY` (model via `EMILY_LLM_MODEL`, default `claude-haiku-5-5`; `EMILY_LLM=off` disables). It is only asked when the rule-based classifier is unsure, its JSON output is schema-validated, and anything it asks Emily to *do* always requires confirmation. `EMILY_DEBUG=1` logs to stderr. Data lives in `data/` (`memory.json`, `events.jsonl`).

## Layout
- `domain/` pure rules and types: mood, personality policy, dialogue state machine, memory records, events.
- `application/` pipeline stages (Normalizer, DialogueResolver, IntentClassifier, EntityExtractor, ContextResolver, MemoryProcessor, ResponseGenerator, StateUpdater), commands, memory service, dialogue manager.
- `infrastructure/` classifiers (rule, LLM, fallback), LLM adapter, NLP, JSON/in-memory repositories, event store, decorators.
- `content/` pt-BR data: intent catalog (your original, verbatim), phrasebook, outcome texts.
- `composition.ts` is the only file that knows concrete classes (dependency injection).

## Desktop companion (Windows)
Double-click `Emily.bat` (or `npm run desktop`). A chibi appears at the bottom-right of your screen; click her to open a type-only chat box, and her replies show up as a speech bubble. Right-click her for "Sair". Transparent areas are click-through. Put your own PNGs in `assets/sprites/` (see `LEIA-ME.txt`); without them a built-in original chibi is drawn.

### Ver a tela
Clique com o botao direito nela e escolha "Olhar minha tela", ou digite "olha minha tela". Ela tira uma captura so naquele momento e manda para a API da Anthropic, que devolve ate 3 sugestoes no balao. Crie o arquivo `anthropic-key.txt` na pasta do app com sua chave (ou defina `ANTHROPIC_API_KEY`). Modelo configuravel com `EMILY_VISION_MODEL`.
