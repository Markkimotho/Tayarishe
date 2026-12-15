export type Illustration = 'cards' | 'code' | 'notes' | 'quiz' | 'sprout' | 'trophy' | 'tutor';

export function StudyArt({ name, size = 100 }: { name: Illustration; size?: number }) {
  return <img src={`/study/${name}.webp`} width={size} height={size} alt="" draggable={false} />;
}
