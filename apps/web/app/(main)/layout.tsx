import { Metadata } from 'next';
import Layout from '../../layout/layout';
import GuardaDeAcceso from '../../layout/GuardaDeAcceso';

interface AppLayoutProps {
    children: React.ReactNode;
}

export const metadata: Metadata = {
    title: 'Taller Mecánico',
    description: 'Sistema de gestión del taller mecánico.',
    robots: { index: false, follow: false },
    viewport: { initialScale: 1, width: 'device-width' },
    icons: {
        icon: '/favicon.ico'
    }
};

export default function AppLayout({ children }: AppLayoutProps) {
    return (
        <Layout>
            <GuardaDeAcceso>{children}</GuardaDeAcceso>
        </Layout>
    );
}
