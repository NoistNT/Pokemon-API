import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, Types } from 'mongoose';
import { DEFAULT_POKEMON_IMAGE } from '../lib/constants';

@Schema({ timestamps: true })
export class Pokemon {
  @Prop({
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    maxlength: 30,
  })
  name!: string;

  @Prop({
    required: true,
    trim: true,
    default: DEFAULT_POKEMON_IMAGE,
  })
  image!: string;

  @Prop({ required: true, default: 1, min: 1, max: 999 })
  hp!: number;

  @Prop({ required: true, default: 1, min: 1, max: 999 })
  attack!: number;

  @Prop({ required: true, default: 1, min: 1, max: 999 })
  defense!: number;

  @Prop({ required: true, default: 1, min: 1, max: 999 })
  speed!: number;

  @Prop({ required: true, default: 1, min: 1, max: 999 })
  height!: number;

  @Prop({ required: true, default: 1, min: 1, max: 999 })
  weight!: number;

  @Prop({ required: true, default: true })
  userCreated!: boolean;

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: 'Type' }],
    required: true,
    validate: {
      validator: (types: Types.ObjectId[]) =>
        Array.isArray(types) && types.length >= 1 && types.length <= 2,
      message: 'types must contain 1 to 2 entries',
    },
  })
  types!: Types.ObjectId[];
}

export interface PokemonResponse {
  results: { name: string }[];
}

export interface PokemonApiResponse {
  id: number;
  name: string;
  sprites: {
    front_default: string;
    other: { home: { front_default: string } };
  };
  stats: [];
  types: [{ type: { name: string } }];
  height: number;
  weight: number;
}

export interface PokemonApi {
  id: number;
  name: string;
  sprites: {
    front_default: string;
    other: {
      home: {
        front_default: string;
      };
    };
  };
  stats: {
    base_stat: number;
  }[];
  types: {
    type: {
      name: string;
    };
  }[];
}

export const PokemonSchema = SchemaFactory.createForClass(Pokemon);
