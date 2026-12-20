import { SearchEntityPayload, SearchByIdEntityPayload } from '@/common/global/SearchPayloads';
import client from '@/infrastructure/clients/baseClient';
import { characterReadConfig, type CharacterRead } from './characterRead';

const searchPathSegment = '/search';

const searchClient = 
{
    search: async <TResponse>(payload?: SearchEntityPayload, read?: CharacterRead): Promise<TResponse> =>
    {
        const response = await client.post<TResponse>(searchPathSegment, payload, read && characterReadConfig(read));
        return response.data;
    },    
    searchById: async <TResponse>(id: string, payload?: SearchByIdEntityPayload, read?: CharacterRead): Promise<TResponse> =>
    {
        const response = await client.post<TResponse>(`${searchPathSegment}/${id}`, payload, read && characterReadConfig(read));
        return response.data;
    }
};

export default searchClient;
