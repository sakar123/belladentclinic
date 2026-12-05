import Hero from './components/Hero';
import Stats from './components/Stats';
import ServicesPreview from './components/ServicesPreview';
import ReviewInvite from './components/ReviewInvite';

export const metadata = {
  title: 'BellaDent Dental Clinic | Lalitpur, Nepal',
  description: 'Find services, directions, and appointment requests for BellaDent Dental Clinic in Lalitpur.',
};

export default function HomePage() {
  return (
    <>
      <Hero />
      <Stats />
      <ServicesPreview />
      <ReviewInvite />
    </>
  );
}
