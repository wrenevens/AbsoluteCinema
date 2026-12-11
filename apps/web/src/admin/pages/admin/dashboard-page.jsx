import { Link } from 'react-router-dom';
import { Building2, DoorOpen, Film, Tags } from 'lucide-react';
import { useAdminCatalog } from '@/admin/api/catalog-context';
import { useAuth } from '@/admin/app/auth-context';
import { StatCard } from '@/admin/components/ui/stat-card';
import { DashboardTemplate } from '@/admin/templates';

export default function DashboardPage() {
  const { branches, genres, movies, rooms } = useAdminCatalog();
  const { branchId } = useAuth();
  const branchName = branches.find(({ id }) => id === branchId)?.name;
  const cards = [
    { label: 'Cụm rạp', count: branches.length, path: 'branches', icon: Building2 },
    { label: 'Phòng chiếu', count: rooms.length, path: 'rooms', icon: DoorOpen },
    { label: 'Phim trong danh mục', count: movies.length, path: 'movies', icon: Film },
    { label: 'Thể loại', count: genres.length, path: 'genres', icon: Tags },
  ];
  return (
    <DashboardTemplate
      title="Tổng quan"
      description={
        branchName ? `Danh mục vận hành tại ${branchName}` : 'Danh mục vận hành toàn hệ thống'
      }
      stats={cards.map(({ label, count, path, icon }) => (
        <Link to={`/admin/${path}`} key={path}>
          <StatCard label={label} value={count.toLocaleString('vi-VN')} icon={icon} />
        </Link>
      ))}
    />
  );
}
