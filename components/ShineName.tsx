/** اسم بتأثير ذهبي لامع — الرموز التعبيرية تُعرض بألوانها الأصلية */
export function ShineName({ name }: { name: string }) {
  const parts = name.split(/(\p{Extended_Pictographic}(?:‍\p{Extended_Pictographic}|️)*)/u).filter(Boolean);
  return (
    <>
      {parts.map((part, index) =>
        /\p{Extended_Pictographic}/u.test(part) ? (
          <span key={index} className="inline-block align-middle text-[0.7em]">{part}</span>
        ) : (
          <span key={index} className="text-shine">{part}</span>
        ),
      )}
    </>
  );
}
