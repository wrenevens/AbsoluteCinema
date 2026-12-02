import { FeaturedMovies } from '../../components/demo/FeaturedMovies';
import { NowShowing } from '../../components/demo/NowShowing';
import './demo.css';

export default function DemoPage() {
  return (
    <main className="demo-home">
      <FeaturedMovies />
      <NowShowing />
    </main>
  );
}
