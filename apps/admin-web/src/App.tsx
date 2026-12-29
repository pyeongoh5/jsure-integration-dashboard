import { Routes, Route, Navigate } from "react-router-dom";
import { LanguageProvider } from "@/lib/i18n";
import { AdminLayout } from "./layouts/AdminLayout";
import { RequireAuth } from "./components/RequireAuth";
import { Overview } from "./pages/Overview";
import { Campaigns } from "./pages/Campaigns";
import { CampaignNew } from "./pages/Campaigns/New";
import { CampaignEdit } from "./pages/Campaigns/Edit";
import { Applicants } from "./pages/Applicants";
import { Drafts } from "./pages/Drafts";
import { Influencers } from "./pages/Influencers";
import { Brands } from "./pages/Brands";
import { Payouts } from "./pages/Payouts";
import { Reports } from "./pages/Reports";
import { Team } from "./pages/Team";
import { Notices } from "./pages/Notices";
import { NoticeEdit } from "./pages/Notices/Edit";
import { Popups } from "./pages/Popups";
import { PopupEdit } from "./pages/Popups/Edit";
import { MessageTemplates } from "./pages/MessageTemplates";
import { MessageTemplateEdit } from "./pages/MessageTemplates/Edit";
import { JwinCampaigns } from "./pages/Jwin/Campaigns";
import { JwinCampaignDetail } from "./pages/Jwin/CampaignDetail";
import { JwinBrandCampaignEdit } from "./pages/Jwin/BrandCampaignEdit";
import { JwinBrandAccounts } from "./pages/Jwin/BrandAccounts";
import { JwinWinners } from "./pages/Jwin/Winners";
import { JwinStats } from "./pages/Jwin/Stats";
import { BuilderSurveys } from "./pages/Builder/Surveys";
import { SurveyEdit } from "./pages/Builder/SurveyEdit";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { Settings } from "./pages/Settings";
import { NotFound } from "./pages/NotFound";

export function App() {
  return (
    <LanguageProvider>
      <Routes>
        <Route path="/" element={<Navigate to="/overview" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          element={
            <RequireAuth>
              <AdminLayout />
            </RequireAuth>
          }
        >
          <Route path="/overview" element={<Overview />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/campaigns" element={<Campaigns />} />
          <Route path="/campaigns/new" element={<CampaignNew />} />
          <Route path="/campaigns/:id/edit" element={<CampaignEdit />} />
          <Route path="/applicants" element={<Applicants />} />
          <Route path="/drafts" element={<Drafts />} />
          <Route path="/influencers" element={<Influencers />} />
          <Route path="/brands" element={<Brands />} />
          <Route path="/payouts" element={<Payouts />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/team" element={<Team />} />
          <Route path="/notices" element={<Notices />} />
          <Route path="/notices/new" element={<NoticeEdit mode="create" />} />
          <Route path="/notices/:id/edit" element={<NoticeEdit mode="edit" />} />
          <Route path="/popups" element={<Popups />} />
          <Route path="/popups/new" element={<PopupEdit mode="create" />} />
          <Route path="/popups/:id/edit" element={<PopupEdit mode="edit" />} />
          <Route path="/message-templates" element={<MessageTemplates />} />
          <Route
            path="/message-templates/:category/:triggerKey"
            element={<MessageTemplateEdit />}
          />

          {/* J-WIN (X 인스턴트윈). 기존 인플루언서 경로와 섞이지 않도록 /jwin 아래에 둔다. */}
          <Route path="/jwin" element={<Navigate to="/jwin/campaigns" replace />} />
          <Route path="/jwin/campaigns" element={<JwinCampaigns />} />
          <Route path="/jwin/campaigns/new" element={<JwinCampaignDetail />} />
          <Route path="/jwin/campaigns/:id" element={<JwinCampaignDetail />} />
          <Route path="/jwin/brand-campaigns/:id" element={<JwinBrandCampaignEdit />} />
          <Route path="/jwin/accounts" element={<JwinBrandAccounts />} />
          <Route path="/jwin/winners" element={<JwinWinners />} />
          <Route path="/jwin/stats" element={<JwinStats />} />

          {/* 빌더 (앙케이트·양식 제작). /builder 아래에 둔다. */}
          <Route path="/builder" element={<Navigate to="/builder/surveys" replace />} />
          <Route path="/builder/surveys" element={<BuilderSurveys />} />
          <Route path="/builder/surveys/new" element={<SurveyEdit mode="create" />} />
          <Route path="/builder/surveys/:id/edit" element={<SurveyEdit mode="edit" />} />
        </Route>
        <Route path="/*" element={<NotFound />} />
      </Routes>
    </LanguageProvider>
  );
}
