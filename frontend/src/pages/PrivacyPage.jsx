import { useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTelegram } from '../hooks/useTelegram';

const PrivacyPage = () => {
  const navigate = useNavigate();
  const { setBackButton, hideBackButton, close } = useTelegram();

  const handleBack = useCallback(() => {
    close();
  }, [close]);

  useEffect(() => {
    window.scrollTo(0, 0);
    setBackButton(handleBack, true);
    return () => hideBackButton();
  }, [handleBack, setBackButton, hideBackButton]);

  return (
    <div className="min-h-screen bg-white p-4 pt-[100px]">
      <h1 className="text-2xl font-bold text-dark mb-6">Политика конфиденциальности</h1>

      <div className="prose prose-sm max-w-none text-gray-700 space-y-4">
        <p className="text-sm text-gray-500">Дата вступления в силу: «15» января 2026 г.</p>

        <p>
          Настоящая Политика конфиденциальности определяет порядок обработки и защиты информации
          о пользователях, получаемой при использовании Telegram-бота @travel24_book_bot.
        </p>

        <h2 className="text-lg font-semibold text-dark mt-6 mb-3">1. Общие положения</h2>

        <p>
          Оператором персональных данных является <strong>ИП Корелова Елизавета Александровна</strong>.
        </p>

        <p>
          Используя Telegram-бота, пользователь подтверждает согласие с настоящей Политикой
          конфиденциальности.
        </p>

        <h2 className="text-lg font-semibold text-dark mt-6 mb-3">2. Какие данные собираются</h2>

        <p>
          В рамках работы Telegram-бота обрабатывается исключительно следующая информация:
        </p>

        <ul className="list-disc pl-6 space-y-2">
          <li>никнейм пользователя в Telegram (username).</li>
        </ul>

        <p>
          Иные персональные данные (ФИО, номер телефона, адрес электронной почты, паспортные данные,
          платежная информация и т.п.) <strong>не собираются и не обрабатываются</strong>.
        </p>

        <h2 className="text-lg font-semibold text-dark mt-6 mb-3">3. Цели обработки данных</h2>

        <p>
          Никнейм пользователя обрабатывается исключительно в целях:
        </p>

        <ul className="list-disc pl-6 space-y-2">
          <li>идентификации пользователя внутри Telegram-бота;</li>
          <li>предоставления доступа к функционалу бота;</li>
          <li>корректной работы сервиса и взаимодействия с пользователем.</li>
        </ul>

        <h2 className="text-lg font-semibold text-dark mt-6 mb-3">4. Правовые основания обработки</h2>

        <p>
          Обработка данных осуществляется на основании:
        </p>

        <ul className="list-disc pl-6 space-y-2">
          <li>добровольного согласия пользователя, выраженного путем начала использования Telegram-бота;</li>
          <li>положений Федерального закона РФ №152-ФЗ «О персональных данных».</li>
        </ul>

        <h2 className="text-lg font-semibold text-dark mt-6 mb-3">5. Передача данных третьим лицам</h2>

        <p>
          Никнеймы пользователей <strong>не передаются третьим лицам</strong>, за исключением случаев,
          прямо предусмотренных законодательством Российской Федерации.
        </p>

        <h2 className="text-lg font-semibold text-dark mt-6 mb-3">6. Хранение и защита данных</h2>

        <p>
          Оператор принимает необходимые организационные и технические меры для защиты обрабатываемой
          информации от неправомерного доступа, изменения, раскрытия или уничтожения.
        </p>

        <p>
          Данные хранятся в течение срока использования пользователем Telegram-бота либо до момента
          прекращения его работы.
        </p>

        <h2 className="text-lg font-semibold text-dark mt-6 mb-3">7. Права пользователя</h2>

        <p>
          Пользователь вправе:
        </p>

        <ul className="list-disc pl-6 space-y-2">
          <li>прекратить использование Telegram-бота;</li>
          <li>запросить удаление своего никнейма из системы бота.</li>
        </ul>

        <h2 className="text-lg font-semibold text-dark mt-6 mb-3">8. Заключительные положения</h2>

        <p>
          Оператор вправе вносить изменения в настоящую Политику конфиденциальности.
          Актуальная редакция размещается в Telegram-боте.
        </p>

        <p>
          По всем вопросам, связанным с обработкой данных, пользователь может обратиться
          по адресу электронной почты:
        </p>

        <div className="bg-gray-50 p-4 rounded-lg mt-4">
          <p className="font-semibold">ИП Корелова Елизавета Александровна</p>
          <p>Email: elizavetakorelova@yandex.com</p>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPage;
