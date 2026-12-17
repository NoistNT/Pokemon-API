import { Types } from 'mongoose';

export interface TypeResponseDto {
  id: string;
  name: string;
  url: string;
}

export interface TypeRecord {
  _id: Types.ObjectId;
  name: string;
  url: string;
}

export function toTypeResponse(type: TypeRecord): TypeResponseDto {
  return {
    id: type._id.toString(),
    name: type.name,
    url: type.url,
  };
}
