import { PageHeader } from '@/components/marketing/PageHeader';
import { SuggestServiceForm } from '@/components/marketing/SuggestServiceForm';
import { Reveal } from '@/components/Reveal';

export default function SuggestServicePage() {
  return (
    <>
      <PageHeader
        eyebrow="Requests"
        title="Suggest a service"
        subtitle="Don't see the service you need a number for? Tell us and we'll take a look."
      />
      <section className="px-6 pb-24">
        <div className="mx-auto max-w-lg">
          <Reveal>
            <SuggestServiceForm />
          </Reveal>
        </div>
      </section>
    </>
  );
}
