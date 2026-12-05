import fs from 'fs';
import path from 'path';
import { parseModelCnf, type ModelConfig } from '../../config/parseModelCnf.ts';

const CNF_PATH = path.resolve(process.cwd(), 'config', 'model.cnf');

let cachedConfig: ModelConfig | null = null;

export function getModelConfig(): ModelConfig {
  if (!cachedConfig) {
    const raw = fs.readFileSync(CNF_PATH, 'utf8');
    cachedConfig = parseModelCnf(raw);
  }
  return cachedConfig;
}

export const MODEL_CONFIG: ModelConfig = getModelConfig();
