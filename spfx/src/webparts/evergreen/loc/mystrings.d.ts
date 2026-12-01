declare interface IEvergreenWebPartStrings {
  PropertyPaneDescription: string;
  DataGroupName: string;
  DataUrlFieldLabel: string;
  DataUrlFieldDescription: string;
  SharingGroupName: string;
  TeamsChannelFieldLabel: string;
  TeamsChannelFieldDescription: string;
}

declare module 'EvergreenWebPartStrings' {
  const strings: IEvergreenWebPartStrings;
  export = strings;
}
