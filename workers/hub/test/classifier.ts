/** A Workers AI that answers each note with what `answer` returns for it. */
export function fakeAi(answer: (content: string) => unknown) {
  const calls: { model: string; input: any }[] = [];
  const ai = {
    async run(model: string, input: any) {
      calls.push({ model, input });
      return { response: answer(input.messages.at(-1).content) };
    },
  } as unknown as Ai;
  return { ai, calls };
}
