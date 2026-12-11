"use client";

import React from "react";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import {
  BillActionListPropsSchema,
  BillTimelinePropsSchema,
  CashflowReliefBarPropsSchema,
  COMPONENT_DESCRIPTIONS,
  HeadroomClearanceMeterPropsSchema,
  LIB_VERSION,
  NextQuestionChipsPropsSchema,
  PurchaseImpactCardPropsSchema,
  QuickOffsetTogglesPropsSchema,
  ScenarioControlPropsSchema,
  SubscriptionCutDeckPropsSchema,
  TruthBreakdownTablePropsSchema,
  VerdictBannerPropsSchema,
} from "./openuiSchemas.ts";
import { VerdictBanner } from "../components/blocks/VerdictBanner.tsx";
import { HeadroomClearanceMeter } from "../components/blocks/HeadroomClearanceMeter.tsx";
import { TruthBreakdownTable } from "../components/blocks/TruthBreakdownTable.tsx";
import { PurchaseImpactCard } from "../components/blocks/PurchaseImpactCard.tsx";
import { QuickOffsetToggles } from "../components/blocks/QuickOffsetToggles.tsx";
import { BillTimeline } from "../components/blocks/BillTimeline.tsx";
import { BillActionList } from "../components/blocks/BillActionList.tsx";
import { SubscriptionCutDeck } from "../components/blocks/SubscriptionCutDeck.tsx";
import { CashflowReliefBar } from "../components/blocks/CashflowReliefBar.tsx";
import { NextQuestionChips } from "../components/blocks/NextQuestionChips.tsx";
import { ScenarioControl } from "../components/blocks/ScenarioControl.tsx";

const VerdictBannerDef = defineComponent({
  name: "VerdictBanner",
  description: COMPONENT_DESCRIPTIONS.VerdictBanner,
  props: VerdictBannerPropsSchema,
  component: ({ props }) => <VerdictBanner focus={props.focus} />,
});

const HeadroomClearanceMeterDef = defineComponent({
  name: "HeadroomClearanceMeter",
  description: COMPONENT_DESCRIPTIONS.HeadroomClearanceMeter,
  props: HeadroomClearanceMeterPropsSchema,
  component: ({ props }) => <HeadroomClearanceMeter compact={props.compact} />,
});

const TruthBreakdownTableDef = defineComponent({
  name: "TruthBreakdownTable",
  description: COMPONENT_DESCRIPTIONS.TruthBreakdownTable,
  props: TruthBreakdownTablePropsSchema,
  component: ({ props }) => <TruthBreakdownTable editable={props.editable} />,
});

const PurchaseImpactCardDef = defineComponent({
  name: "PurchaseImpactCard",
  description: COMPONENT_DESCRIPTIONS.PurchaseImpactCard,
  props: PurchaseImpactCardPropsSchema,
  component: ({ props }) => (
    <PurchaseImpactCard allowPriceSlider={props.allowPriceSlider ?? true} />
  ),
});

const QuickOffsetTogglesDef = defineComponent({
  name: "QuickOffsetToggles",
  description: COMPONENT_DESCRIPTIONS.QuickOffsetToggles,
  props: QuickOffsetTogglesPropsSchema,
  component: () => <QuickOffsetToggles />,
});

const BillTimelineDef = defineComponent({
  name: "BillTimeline",
  description: COMPONENT_DESCRIPTIONS.BillTimeline,
  props: BillTimelinePropsSchema,
  component: () => <BillTimeline />,
});

const BillActionListDef = defineComponent({
  name: "BillActionList",
  description: COMPONENT_DESCRIPTIONS.BillActionList,
  props: BillActionListPropsSchema,
  component: ({ props }) => (
    <BillActionList
      filter={props.filter ?? "before_payday"}
      highlightIds={props.highlightIds ?? []}
    />
  ),
});

const SubscriptionCutDeckDef = defineComponent({
  name: "SubscriptionCutDeck",
  description: COMPONENT_DESCRIPTIONS.SubscriptionCutDeck,
  props: SubscriptionCutDeckPropsSchema,
  component: ({ props }) => (
    <SubscriptionCutDeck
      onlyBeforePayday={props.onlyBeforePayday ?? false}
      highlightIds={props.highlightIds ?? []}
    />
  ),
});

const CashflowReliefBarDef = defineComponent({
  name: "CashflowReliefBar",
  description: COMPONENT_DESCRIPTIONS.CashflowReliefBar,
  props: CashflowReliefBarPropsSchema,
  component: () => <CashflowReliefBar />,
});

const NextQuestionChipsDef = defineComponent({
  name: "NextQuestionChips",
  description: COMPONENT_DESCRIPTIONS.NextQuestionChips,
  props: NextQuestionChipsPropsSchema,
  component: ({ props }) => <NextQuestionChips chips={props.chips} />,
});

const ScenarioControlDef = defineComponent({
  name: "ScenarioControl",
  description: COMPONENT_DESCRIPTIONS.ScenarioControl,
  props: ScenarioControlPropsSchema,
  component: () => <ScenarioControl />,
});

const ContentBlockRef = z.union([
  VerdictBannerDef.ref,
  HeadroomClearanceMeterDef.ref,
  TruthBreakdownTableDef.ref,
  PurchaseImpactCardDef.ref,
  QuickOffsetTogglesDef.ref,
  BillTimelineDef.ref,
  BillActionListDef.ref,
  SubscriptionCutDeckDef.ref,
  CashflowReliefBarDef.ref,
  NextQuestionChipsDef.ref,
  ScenarioControlDef.ref,
]);

const ColumnsDef = defineComponent({
  name: "Columns",
  description: COMPONENT_DESCRIPTIONS.Columns,
  props: z.object({
    left: z.array(ContentBlockRef),
    right: z.array(ContentBlockRef),
  }),
  component: ({ props, renderNode }) => (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5">
      <div className="flex min-w-0 flex-col gap-4 md:gap-5">{renderNode(props.left)}</div>
      <div className="flex min-w-0 flex-col gap-4 md:gap-5">{renderNode(props.right)}</div>
    </div>
  ),
});

const StackDef = defineComponent({
  name: "Stack",
  description: COMPONENT_DESCRIPTIONS.Stack,
  props: z.object({
    children: z.array(z.union([ContentBlockRef, ColumnsDef.ref])),
  }),
  component: ({ props, renderNode }) => (
    <div className="flex min-w-0 flex-col gap-4 md:gap-5">{renderNode(props.children)}</div>
  ),
});

export const library = createLibrary({
  id: LIB_VERSION,
  root: "Stack",
  components: [
    StackDef,
    ColumnsDef,
    VerdictBannerDef,
    HeadroomClearanceMeterDef,
    TruthBreakdownTableDef,
    PurchaseImpactCardDef,
    QuickOffsetTogglesDef,
    BillTimelineDef,
    BillActionListDef,
    SubscriptionCutDeckDef,
    CashflowReliefBarDef,
    NextQuestionChipsDef,
    ScenarioControlDef,
  ],
});
