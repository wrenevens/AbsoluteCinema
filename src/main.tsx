import '@fontsource-variable/inter';
import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { AppLayout } from './app/AppLayout';

const DemoPage = lazy(() => import('./app/demo/DemoPage'));
const MovieDetailPage = lazy(() => import('./app/movie/MovieDetailPage'));
const ShowtimePage = lazy(() => import('./app/movie/ShowtimePage'));
const SeatSelectionPage = lazy(() => import('./app/movie/SeatSelectionPage'));
const PaymentResultPage = lazy(() => import('./app/booking/PaymentResultPage'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DemoPage />} />
          <Route path="demo" element={<DemoPage />} />
          <Route path="movie/:id" element={<MovieDetailPage />} />
          <Route path="movie/:id/showtimes" element={<ShowtimePage />} />
          <Route path="movie/:id/seats" element={<SeatSelectionPage />} />
          <Route path="booking/result" element={<PaymentResultPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
