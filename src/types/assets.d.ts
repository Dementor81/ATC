declare module "*.svg" {
  const url: string;
  export default url;
}

declare module "*.csv" {
  const content: string;
  export default content;
}
