import rawModelCnf from '../../config/model.cnf?raw';
import { parseModelCnf, type ModelConfig } from '../../config/parseModelCnf';

export const MODEL_CONFIG: ModelConfig = parseModelCnf(rawModelCnf);
