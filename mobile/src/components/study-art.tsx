import { Image } from 'expo-image';

const artwork = {
  mark: require('../../assets/images/mark.png'),
  notes: require('../../assets/study/notes.webp'),
  tutor: require('../../assets/study/tutor.webp'),
  code: require('../../assets/study/code.webp'),
  cards: require('../../assets/study/cards.webp'),
  sprout: require('../../assets/study/sprout.webp'),
  trophy: require('../../assets/study/trophy.webp'),
  quiz: require('../../assets/study/quiz.webp'),
};

export function StudyArt({ name, size = 100 }: { name: keyof typeof artwork; size?: number }) {
  return <Image source={artwork[name]} style={{ width: size, height: size }} accessible={false} contentFit="contain" />;
}
