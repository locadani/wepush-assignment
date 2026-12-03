import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { Layout } from '@/components/layout.tsx';
import { CampaignDetailPage } from '@/pages/campaign-detail.tsx';
import { CampaignListPage } from '@/pages/campaign-list.tsx';
import { MatchesPage } from '@/pages/matches.tsx';
import { MyBidsPage } from '@/pages/my-bids.tsx';
import { NewAdvertiserPage } from '@/pages/new-advertiser.tsx';
import { NewCampaignPage } from '@/pages/new-campaign.tsx';
import { NewCreatorPage } from '@/pages/new-creator.tsx';
import { StartPage } from '@/pages/start.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<StartPage />} />
        <Route path="/advertisers/new" element={<NewAdvertiserPage />} />
        <Route path="/creators/new" element={<NewCreatorPage />} />
        <Route path="/advertisers/:advertiserId" element={<Layout role="advertiser" />}>
          <Route path="campaigns" element={<CampaignListPage />} />
          <Route path="campaigns/new" element={<NewCampaignPage />} />
          <Route path="campaigns/:campaignId" element={<CampaignDetailPage />} />
        </Route>
        <Route path="/creators/:creatorId" element={<Layout role="creator" />}>
          <Route path="matches" element={<MatchesPage />} />
          <Route path="bids" element={<MyBidsPage />} />
        </Route>
        <Route path="*" element={<p className="p-5">Page not found. <Link to="/" className="text-primary underline">Go to start</Link></p>} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
