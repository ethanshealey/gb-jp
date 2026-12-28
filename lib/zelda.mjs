// Zelda: The Minish Cap's text code. Used to extract the script and to read the running game.

// Characters in code order, read off the game's own font. Byte 0x0b-0x0f picks a page and the next byte a character on it.
export const ZELDA = {
  main: 'あアいイうをえエおオぁァぃィぅゥ ！”わワっッ\'（）、。,ー.ヲ0123456789:ぇェぉォ？～ABCDEFGHIJKLMNOPQRSTUVWXYZぬやヤゆユ'
    + '`abcdefghijklmnopqrstuvwxyzヌよヨんンなナにニー…ねネのノまマみミむムめメもモらラりリるルれレろロゃャゅュょョヴがガぎギぐグげゲごゴざ'
    + 'ザじジずズぜゼぞゾだダぢヂづヅでデどドばバびビぶブべベぼボぱパぴピぷプぺペぽポウかカきキくクけケこコさサしシすスせセそソたタちチつツてテとトはハひヒふフへヘほホ', // from code 0x10
  0x0c: 'ABLR↑↓←→✚', // buttons
  0x0d: ' 冒険者洞行世界集必要教覚今時石持上全員見中自動的目復活高気伝蝕人勇出木実知赤力青守緑歩速段階押一度投使体別剣以説方合弓矢息町何'
    + '道大弱話風魔封印最近臣変感心配言強暴々災身戦少離用王断無礼手作美残念分我名連思年良花日宮殿助小姫向借抜去倒先住妖精呪示会刻入真開'
    + '画面右下早立進前受落長羽越果火解回帰救老古後光攻根再指事取盾域乗森聖昔足待達誰弾追敵当湖特倍物壁返本満戻役神数応図専湯民電源次弟'
    + '子確他遊消氷炎多探©®左地悪善遠低水東西南北紫黄白黒岩山窟銀金川空海城色同部引両点法穴場所台音転斬宝箱家草間彼式庭国武術賢平苦和',
  0x0e: '聞工口里折秘技優勝邪突屋原店主現女牧墓流谷闇雲滝娘撃通信滅続兵士境丘林',
  0x0f: ' ▶「」×“・↑↓←→♪♥&"°#$%*+/;<=>@[¥]^_',
};

export function decodeZelda(rom, at) {
  let out = '';
  for (let i = at; i < Math.min(at + 4000, rom.length); i++) {
    const b = rom[i];
    if (b === 0 || b === 7) return tidyZelda(out); // 7 carries on in another message
    if (b === 0x0a) out += '\n';
    else if (b >= 0x10) out += ZELDA.main[b - 0x10];
    else if (ZELDA[b]) out += ZELDA[b][rom[++i]] ?? `[${b.toString(16)} ${rom[i].toString(16)}]`;
    else if (b === 5) { out += '▶'; if (rom[++i] !== 0xff) i++; } // an answer to choose
    else if (b === 6) out += rom[++i] ? `{VAR_${rom[i]}}` : '{PLAYER}';
    else if (b === 4) { if (rom[++i] === 0x10) i++; } // timing
    else i += b === 3 ? 2 : 1; // sound; colour and speed
  }
  return null;
}

// Spaces only centre the text, and blank lines only fill up the message box.
export const tidyZelda = (s) => s.split('\n').map((l) => l.trim().replace(/ +/g, ' ')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
