/** Nonproduction structured requirement assessment. Does not rank, mutate or replace search results. */
export function assessRequirement(facts, key, {platform, capability, declaredPlatforms = [], requiresBuiltIn = true}) {
  if (!declaredPlatforms.includes(platform)) return {status: 'unavailable-platform', eligible: false};
  const policy = facts[key]?.[platform];
  if (!policy) return {status: 'unverified', eligible: false};
  if (policy.builtIn.includes(capability)) return {status:'source-inspected', eligible:true};
  if (policy.consumer.includes(capability)) return {status:'consumer-required', eligible:!requiresBuiltIn};
  if (policy.unsupported.includes(capability)) return {status:'unsupported', eligible:false};
  return {status:'unverified', eligible:false};
}
