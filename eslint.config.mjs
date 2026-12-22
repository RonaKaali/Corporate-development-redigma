import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", "prototype-r6/**", "prototype-r6-src/**"] },
  ...nextCoreWebVitals,
  ...nextTypescript,
];

export default config;
