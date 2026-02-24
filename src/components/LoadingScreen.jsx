import { Plane } from 'lucide-react';

const LoadingScreen = () => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-primary-500 to-primary-700 p-4">
      <div className="animate-bounce mb-6">
        <Plane className="w-16 h-16 text-white" />
      </div>
      <h1 className="text-2xl font-bold text-white mb-2">Travel Book</h1>
      <p className="text-primary-100 animate-pulse">Загрузка...</p>
    </div>
  );
};

export default LoadingScreen;
