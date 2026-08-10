export type NativeAnswerLanguage =
  | 'hi'
  | 'gu'
  | 'mr'
  | 'bn'
  | 'as'
  | 'or'
  | 'ne'
  | 'mai'
  | 'ks'
  | 'sd'
  | 'mni'
  | 'sat'
  | 'brx'
  | 'doi'
  | 'kok'
  | 'sa'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'ur';

export type NativeAnswerTopic =
  | 'gold_rate'
  | 'estimate'
  | 'security'
  | 'showroom'
  | 'exchange'
  | 'making'
  | 'diamond'
  | 'payment'
  | 'complaint'
  | 'custom_design'
  | 'collection'
  | 'design_image'
  | 'lead_saved'
  | 'lead_prompt'
  | 'callback'
  | 'default';

export type NativeAnswerLabels = {
  address: string;
  phone: string;
  product: string;
  rateTime: string;
};

export type NativeAnswerCopyPack = {
  topics: Record<NativeAnswerTopic, string>;
  labels: NativeAnswerLabels;
};
