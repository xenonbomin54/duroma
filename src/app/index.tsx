import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Stage } from '@/components/Stage';

export default function Splash() {
  useEffect(() => {
    const t = setTimeout(() => router.replace('/welcome'), 1200);
    return () => clearTimeout(t);
  }, []);

  return (
    <Stage>
      <Image
        source={require('../../assets/images/splash.svg')}
        style={{ width: 402, height: 874 }}
        contentFit="fill"
      />
    </Stage>
  );
}
