import { z } from "zod";

// Run before constructing schemas. MV3 forbids runtime eval, including Zod's JIT probe.
z.config({ jitless: true });
