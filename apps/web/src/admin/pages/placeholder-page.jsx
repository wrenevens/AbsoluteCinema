import { Construction } from 'lucide-react';
import { Card } from '@/admin/components/ui/card';

export default function PlaceholderPage({ title }) {
  return (
    <div className="p-4 md:p-6 lg:p-8">
      <Card className="flex min-h-[420px] flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-primary-50 text-primary-600">
          <Construction size={24} aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">{title}</h1>
        <p className="max-w-md text-sm text-neutral-500">
          Trang này đang được xây dựng. Vui lòng quay lại sau để sử dụng đầy đủ tính năng.
        </p>
      </Card>
    </div>
  );
}
