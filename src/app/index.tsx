import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Stage } from '@/components/Stage';
import { useAuth } from '@/lib/auth';

export default function Splash() {
  const { ready, session } = useAuth();

  useEffect(() => {
    if (!ready) return;
    // Someone already signed in skips the welcome screens.
    const t = setTimeout(() => router.replace(session ? '/home' : '/welcome'), 1200);
    return () => clearTimeout(t);
  }, [ready, session]);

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
