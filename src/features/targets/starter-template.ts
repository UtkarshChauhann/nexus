/** Optional, explicit template data. No company-specific model or startup seed. */
export const IBM_STARTER = {
  key: "ibm-ase-v1",
  company: "IBM",
  role: "Associate System Engineer",
  stages: [
    { name: "Online Assessment", status: "COMPLETED" },
    { name: "Coding Assessment", status: "PENDING" },
    { name: "SHL Spoken English", status: "PENDING" },
    { name: "Knockri Behavioral Assessment", status: "PENDING" },
    { name: "Technical / HR Interview", status: "PENDING" },
  ],
} as const;
