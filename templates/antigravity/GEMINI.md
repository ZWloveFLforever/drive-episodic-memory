# Cross-AI Shared Memory Trigger

When the user asks to recall, read, search, save, or organize shared memory across AI assistants (or reaches an important milestone worth archiving), **immediately load the `shared-memory-sync` skill** and use its one-shot script `mem.mjs` (1-turn read/write, zero human formatting, English skeleton + user-language flesh).

When the conversation does not involve memory, do not trigger or read the memory bank (zero background token overhead).
