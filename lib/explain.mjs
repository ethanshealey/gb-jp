// Asks Claude to explain one game line, or to read the game's screen. Server only: it uses the API key.
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { place } from './line.mjs';

export const MODEL = 'claude-sonnet-5-6';

const Explanation = z.object({
  sentences: z.array(z.object({
    words: z.array(z.object({
      text: z.string().describe('The word copied from the line, character for character'),
      kanji: z.string().optional().describe('The same word, same form, as it is usually written with kanji. Leave out if that is the same as text'),
      reading: z.string().optional().describe('Reading of the whole word in hiragana. Leave out if neither text nor kanji contains kanji'),
      dictionary: z.string().optional().describe('Dictionary form, with kanji where usual. Leave out if it is the same as kanji or text'),
      dictionaryReading: z.string().optional().describe('Reading of the dictionary form in kana. Leave out if there is no dictionary field or it has no kanji'),
      meaning: z.string().optional().describe('Meaning in this line, in a few words. For a particle or ending, what it does here. Leave out for punctuation and names in braces'),
    })).describe('The whole sentence in order, split into words. Particles and punctuation are words of their own. Keep a verb or adjective together with its endings.'),
    english: z.string().describe('Close, natural English translation of this sentence alone'),
  })).describe('The whole line in order, one sentence at a time. A sentence that runs over a line break or a pause stays whole. Each menu entry or choice counts as a sentence'),
  englishMatches: z.boolean().describe('false if the English is clearly the translation of some other line'),
  grammar: z.array(z.object({ pattern: z.string(), note: z.string() })).describe('At most three points, one plain sentence each'),
});

const Screen = Explanation.omit({ englishMatches: true }).extend({
  japanese: z.string().describe('The Japanese text the player is reading, copied exactly, with its line breaks. Empty if there is none'),
});

const SYSTEM = `You explain lines from Japanese video games to an English speaker who is learning Japanese by playing.
The game often writes in kana with spaces between phrases; work out the intended words from context and from the English.
Together the words of all the sentences must spell out the line exactly, leaving out only spaces and line breaks. Names in braces such as {PLAYER} are words too: copy them as they are.
If the English does not match the Japanese, ignore it and explain the Japanese. Be accurate: leave a point out rather than guess.`;

const READ = `You are given a picture of the game's screen. Copy the Japanese the player is reading right now, then explain it.
If there is a dialogue or message box, copy only what is in it. Otherwise copy the menu or other text that matters most. Leave out numbers, meters and button prompts around it.
The picture is small pixel lettering, so check similar kana such as シ and ツ, or ば and ぱ, against what makes sense.`;

async function ask(client, system, content, schema) {
  const message = await client.messages.parse({
    model: MODEL,
    max_tokens: 10000,
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort: 'low', format: zodOutputFormat(schema) },
  });
  const answer = message.parsed_output;
  if (message.stop_reason !== 'end_turn' || !answer) throw new Error(`No usable answer (${message.stop_reason})`);
  const { sentences, ...rest } = answer;
  return {
    words: sentences.flatMap(({ words }, sentence) => words.map((word) => ({ ...word, sentence }))),
    sentences: sentences.map((s) => s.english), literal: sentences.map((s) => s.english).join(' '),
    ...rest, usage: { input: message.usage.input_tokens, output: message.usage.output_tokens },
  };
}

/** Returns the explanation, or throws if the reply is unusable or explains a different wording. */
export async function explain(client, { title, ja, en }) {
  const answer = await ask(client, SYSTEM, JSON.stringify({ game: title, japanese: ja, english: en }), Explanation);
  if (!place(ja, answer.words)) throw new Error('The answer explains different wording');
  return answer;
}

/** Reads a picture of the screen (a PNG in base64). The answer also has `ja`, the text it found, which may be empty. */
export async function readScreen(client, { title, image }) {
  const { japanese: ja, ...answer } = await ask(client, `${SYSTEM}\n\n${READ}`, [
    { type: 'image', source: { type: 'base64', media_type: 'image/png', data: image } },
    { type: 'text', text: JSON.stringify({ game: title }) },
  ], Screen);
  // Words that don't spell out the text can't be tapped, but the translation is still worth showing.
  return { ...answer, ja, words: place(ja, answer.words) ? answer.words : [], englishMatches: true };
}
