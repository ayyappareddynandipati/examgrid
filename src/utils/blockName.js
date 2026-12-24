// "A" -> "Block A"; "Oak Block" already says it.
export const blockName = (block = '') => (/block/i.test(block) ? block : `Block ${block}`);
